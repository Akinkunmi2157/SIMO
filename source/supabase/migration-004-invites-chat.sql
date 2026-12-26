-- =====================================================================
--  SIMO migration 004 — supervisor invitations + live messaging
--    1. invitations:   a student creates a link for their supervisor;
--                      when the supervisor signs up / signs in with it,
--                      they are linked to that student automatically.
--    2. message_reads: when each person last read each conversation
--                      (unread badges and ✓✓ read ticks).
--    3. Realtime:      new messages arrive instantly, like WhatsApp.
--    4. Chat messages: short replies ("ok", "👍") are allowed; only
--                      keyboard mashing is refused.
--  Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------- 1. invitations
create table if not exists public.invitations (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  student_id  uuid not null references public.students(id) on delete cascade,
  role        text not null check (role in ('industry_supervisor','school_supervisor')),
  email       text not null default '',
  status      text not null default 'pending' check (status in ('pending','accepted','cancelled')),
  accepted_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists invitations_student on public.invitations (student_id);

alter table public.invitations enable row level security;
drop policy if exists "invites read"   on public.invitations;
drop policy if exists "invites insert" on public.invitations;
drop policy if exists "invites update" on public.invitations;
create policy "invites read"   on public.invitations for select to authenticated
  using (student_id = auth.uid() or public.is_admin() or accepted_by = auth.uid());
create policy "invites insert" on public.invitations for insert to authenticated
  with check (student_id = auth.uid() and status = 'pending' and length(code) >= 12);
-- the student can cancel their own pending invitations
create policy "invites update" on public.invitations for update to authenticated
  using (student_id = auth.uid() or public.is_admin())
  with check ((student_id = auth.uid() and status in ('pending','cancelled') and accepted_by is null) or public.is_admin());

-- What the invitation page shows before signing in: who invited you, and for which role.
-- Reveals only the student's name, institution and placement — nothing else.
create or replace function public.invitation_preview(code text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('student_name', p.full_name, 'institution', s.institution,
                           'company_name', s.company_name, 'role', i.role, 'status', i.status)
  from public.invitations i
  join public.students s on s.id = i.student_id
  join public.profiles p on p.id = i.student_id
  where i.code = invitation_preview.code
$$;

-- Accept: link the signed-in supervisor to the student
create or replace function public.accept_invitation(code text)
returns json language plpgsql security definer set search_path = public as $$
declare inv public.invitations; myrole text; sname text;
begin
  if auth.uid() is null then raise exception 'Sign in first to accept the invitation.'; end if;
  select * into inv from public.invitations i where i.code = accept_invitation.code for update;
  if not found or inv.status = 'cancelled' then
    raise exception 'This invitation link is not valid any more. Ask the student to send a new one.';
  end if;
  if inv.status = 'accepted' and inv.accepted_by is distinct from auth.uid() then
    raise exception 'This invitation has already been used by someone else.';
  end if;
  select role into myrole from public.profiles where id = auth.uid();
  if myrole is distinct from inv.role then
    raise exception 'This invitation is for an % supervisor. Your account is registered as: %. Sign in with an % supervisor account.',
      case when inv.role = 'industry_supervisor' then 'industry-based' else 'institution-based' end,
      replace(coalesce(myrole, 'unknown'), '_', ' '),
      case when inv.role = 'industry_supervisor' then 'industry-based' else 'institution-based' end;
  end if;
  perform set_config('simo.accepting_invite', 'on', true);   -- lets protect_assignment allow this one change
  if inv.role = 'industry_supervisor' then
    update public.students set industry_supervisor_id = auth.uid() where id = inv.student_id;
  else
    update public.students set school_supervisor_id = auth.uid() where id = inv.student_id;
  end if;
  perform set_config('simo.accepting_invite', 'off', true);
  update public.invitations set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = inv.id;
  update public.invitations set status = 'cancelled'
    where student_id = inv.student_id and role = inv.role and status = 'pending' and id <> inv.id;
  select full_name into sname from public.profiles where id = inv.student_id;
  return json_build_object('student_id', inv.student_id, 'student_name', sname);
end $$;

-- Students still cannot reassign supervisors themselves; admins and accepted invitations can.
create or replace function public.protect_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;   -- SQL editor / service role
  if public.is_admin() or current_setting('simo.accepting_invite', true) = 'on' then return new; end if;
  new.industry_supervisor_id := old.industry_supervisor_id;
  new.school_supervisor_id   := old.school_supervisor_id;
  return new;
end $$;

-- ---------------------------------------------------------------- 2. read receipts
create table if not exists public.message_reads (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  student_id   uuid not null references public.students(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, student_id)
);
alter table public.message_reads enable row level security;
drop policy if exists "reads read"   on public.message_reads;
drop policy if exists "reads insert" on public.message_reads;
drop policy if exists "reads update" on public.message_reads;
create policy "reads read"   on public.message_reads for select to authenticated using (public.can_view_student(student_id));
create policy "reads insert" on public.message_reads for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_student(student_id));
create policy "reads update" on public.message_reads for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- 3. chat message check
-- Replaces the stricter check from migration 003 for messages only.
create or replace function public.simo_is_mash(t text) returns boolean
language plpgsql immutable as $$
declare w text; letters text; total int := 0; bad int := 0;
begin
  for w in select x from regexp_split_to_table(btrim(coalesce(t,'')), '\s+') as x loop
    if w ~ '[0-9]' then continue; end if;
    letters := lower(regexp_replace(w, '[^A-Za-z]', '', 'g'));
    if length(letters) < 4 then continue; end if;
    if regexp_replace(w, '[^A-Za-z]', '', 'g') ~ '^[A-Z]{2,6}s?$' then continue; end if;
    total := total + 1;
    if letters !~ '[aeiouy]' or letters ~ '([a-z])\1\1\1' or letters ~ '[bcdfghjklmnpqrstvwxz]{6,}'
       or letters ~ '(qwer|asdf|zxcv|hjkl|sdfgh|dfghj|fghjk|lkjh|mnbv)' or letters ~ '^(.{1,3})\1{2,}$'
    then bad := bad + 1; end if;
  end loop;
  return total > 0 and (bad::numeric / total >= 0.5);
end $$;

create or replace function public.simo_check_comment() returns trigger
language plpgsql as $$
begin
  if btrim(coalesce(new.body, '')) = '' then perform public.simo_reject('Type a message first.'); end if;
  if length(new.body) > 4000 then perform public.simo_reject('Messages can be at most 4000 characters.'); end if;
  if public.simo_is_mash(new.body) then perform public.simo_reject('That message does not look like real words.'); end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.comments;
create trigger simo_quality before insert or update on public.comments for each row execute function public.simo_check_comment();

-- ---------------------------------------------------------------- 4. realtime (live updates)
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['comments','message_reads','students','invitations'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------- access
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.invitations, public.message_reads to authenticated;
revoke all on public.invitations, public.message_reads from anon;
grant execute on function public.invitation_preview(text) to anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.simo_is_mash(text) to authenticated;
