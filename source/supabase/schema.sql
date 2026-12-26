-- =====================================================================
--  SIWES Logbook & Industrial Training Monitoring System
--  Supabase / PostgreSQL schema
--  Run this whole file once in: Supabase Dashboard -> SQL Editor -> New query
-- =====================================================================

-- ---------- Clean re-run support (safe on a fresh project) ----------
drop table if exists public.assessments cascade;
drop table if exists public.comments cascade;
drop table if exists public.evaluations cascade;
drop table if exists public.reports cascade;
drop table if exists public.log_entries cascade;
drop table if exists public.students cascade;
drop table if exists public.profiles cascade;

-- =====================================================================
--  TABLES
-- =====================================================================

-- One row per user (created automatically on sign-up by a trigger)
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text not null default '',
  role        text not null default 'student'
              check (role in ('student','industry_supervisor','school_supervisor','admin')),
  phone       text default '',
  organisation text default '',   -- company (industry supervisor) or department (school supervisor)
  signature   text default '',    -- drawn signature, PNG data URL (printed on the logbook)
  job_title   text default '',    -- supervisors: position / rank (e.g. Senior Engineer, Lecturer II)
  institution text default '',    -- institution-based supervisors: their university / polytechnic
  created_at  timestamptz not null default now()
);

-- Placement / bio-data for students
create table public.students (
  id                     uuid primary key references public.profiles(id) on delete cascade,
  matric_no              text default '',
  institution            text default '',
  faculty                text default '',
  department             text default '',
  course                 text default '',
  level                  text default '',
  company_name           text default '',
  company_address        text default '',
  company_sector         text default '',   -- "Type of Business"
  company_size           text default '' check (company_size in ('','Large','Medium','Small')),
  products               text default '',   -- products / jobs undertaken, one per line
  org_structure          text default '',   -- description of organisation structure
  org_chart              text default '',   -- organisation chart image (data URL)
  photo                  text default '',   -- passport photograph (data URL)
  siwes_phase            text not null default 'SIWES I' check (siwes_phase in ('SIWES I','SIWES II')),
  start_date             date,
  end_date               date,
  industry_supervisor_id uuid references public.profiles(id) on delete set null,
  school_supervisor_id   uuid references public.profiles(id) on delete set null,
  created_at             timestamptz not null default now()
);

-- Daily logbook entries
create table public.log_entries (
  id                uuid primary key default gen_random_uuid(),
  student_id        uuid not null references public.students(id) on delete cascade,
  entry_date        date not null,
  week_no           int  not null default 1,
  activities        text not null,
  skills            text default '',
  tools             text default '',
  hours             numeric(4,1) not null default 8 check (hours >= 0 and hours <= 24),
  absent            boolean not null default false,   -- true = absent; activities holds the reason
  status            text not null default 'pending' check (status in ('pending','approved','rejected')),
  supervisor_comment text default '',
  reviewed_by       uuid references public.profiles(id) on delete set null,
  reviewed_at       timestamptz,
  created_at        timestamptz not null default now(),
  unique (student_id, entry_date)
);

-- Weekly and monthly reports
create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references public.students(id) on delete cascade,
  type            text not null check (type in ('weekly','monthly')),
  period_no       int  not null,
  period_start    date not null,
  period_end      date not null,
  summary         text not null,
  challenges      text default '',
  lessons         text default '',
  dept_section    text default '',   -- weekly: Dept/Section
  project         text default '',   -- weekly: Project/Job for the week
  status          text not null default 'submitted' check (status in ('submitted','approved','needs_revision')),
  reviewer_comment text default '',
  reviewed_by     uuid references public.profiles(id) on delete set null,
  reviewed_at     timestamptz,
  industry_comment    text default '',   -- monthly: "additional comment by industry-based supervisor"
  industry_comment_by uuid references public.profiles(id) on delete set null,
  industry_comment_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (student_id, type, period_no)
);

-- End of Industrial Training Evaluation (Performance rating: Outstanding 6 / Satisfactory 5 / Poor 3)
create table public.evaluations (
  id                  uuid primary key default gen_random_uuid(),
  student_id          uuid not null references public.students(id) on delete cascade,
  evaluator_id        uuid not null references public.profiles(id) on delete cascade,
  evaluator_role      text not null check (evaluator_role in ('industry_supervisor','school_supervisor')),
  attendance          int not null check (attendance in (3,5,6)),
  punctuality         int not null check (punctuality in (3,5,6)),
  work_output         int not null check (work_output in (3,5,6)),
  quality_of_work     int not null check (quality_of_work in (3,5,6)),
  technical_knowledge int not null check (technical_knowledge in (3,5,6)),
  attitude            int not null check (attitude in (3,5,6)),
  discipline          int not null check (discipline in (3,5,6)),
  cooperation         int not null check (cooperation in (3,5,6)),
  dependability       int not null check (dependability in (3,5,6)),
  initiative          int not null check (initiative in (3,5,6)),
  remarks             text default '',   -- comment on the evaluation page
  overall_comment     text default '',   -- "Overall comment" on the attendance register page
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (student_id, evaluator_role)
);

-- Communication thread between a student and their supervisors
create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now()
);

-- Scoring sheet by the Assessment Committee (for official use by the university)
create table public.assessments (
  student_id        uuid primary key references public.students(id) on delete cascade,
  report_score      int check (report_score between 0 and 100),   -- Student's End of Training Report, %
  committee_members text default '',                             -- one name per line
  entered_by        uuid references public.profiles(id) on delete set null,
  updated_at        timestamptz not null default now()
);

create index on public.log_entries (student_id, entry_date);
create index on public.reports (student_id, type, period_no);
create index on public.comments (student_id, created_at);
create index on public.students (industry_supervisor_id);
create index on public.students (school_supervisor_id);

-- =====================================================================
--  HELPER FUNCTIONS (security definer so they can be used inside RLS)
-- =====================================================================
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

-- true if the current user is the student, one of their supervisors, or an admin
create or replace function public.can_view_student(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = sid
      or public.is_admin()
      or exists (select 1 from public.students s
                 where s.id = sid
                   and (s.industry_supervisor_id = auth.uid() or s.school_supervisor_id = auth.uid()))
$$;

create or replace function public.is_supervisor_of(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.students s
                 where s.id = sid
                   and (s.industry_supervisor_id = auth.uid() or s.school_supervisor_id = auth.uid()))
$$;

-- =====================================================================
--  TRIGGERS
-- =====================================================================

-- 1) Create profile (+ student row) automatically when someone signs up.
--    Nobody can sign up as admin; promote admins manually (see bottom).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := coalesce(new.raw_user_meta_data->>'role', 'student');
begin
  if r not in ('student','industry_supervisor','school_supervisor') then r := 'student'; end if;
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email, r);
  if r = 'student' then
    insert into public.students (id) values (new.id);
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- 2) Users cannot change their own role; only admins can.
create or replace function public.protect_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- SQL editor / service role (no signed-in user): allow everything
  if auth.uid() is null then return new; end if;
  if new.role is distinct from old.role and not public.is_admin() then
    new.role := old.role;
  end if;
  if new.role = 'student' and old.role <> 'student' then
    insert into public.students (id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
for each row execute function public.protect_role();

-- 3) Students cannot reassign their own supervisors; only admins can.
create or replace function public.protect_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- SQL editor / service role (no signed-in user): allow everything
  if auth.uid() is null then return new; end if;
  if not public.is_admin() then
    new.industry_supervisor_id := old.industry_supervisor_id;
    new.school_supervisor_id   := old.school_supervisor_id;
  end if;
  return new;
end $$;
create trigger students_protect_assignment before update on public.students
for each row execute function public.protect_assignment();

-- 4) Log entries: students edit content (status resets to pending);
--    supervisors only change review fields; approved entries are locked.
create or replace function public.guard_log_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- SQL editor / service role (no signed-in user): allow everything
  if auth.uid() is null then return new; end if;
  if auth.uid() = old.student_id then
    if old.status = 'approved' then
      raise exception 'Approved log entries cannot be edited';
    end if;
    new.status := 'pending';
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
    new.supervisor_comment := old.supervisor_comment;
  elsif not public.is_admin() then
    -- supervisor: keep the student's content untouched
    new.entry_date := old.entry_date;  new.week_no := old.week_no;
    new.activities := old.activities;  new.skills  := old.skills;
    new.tools      := old.tools;       new.hours   := old.hours;
    new.absent     := old.absent;
    new.student_id := old.student_id;
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;
create trigger log_entries_guard before update on public.log_entries
for each row execute function public.guard_log_entry();

-- 5) Same rule for weekly/monthly reports.
create or replace function public.guard_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare ind uuid;
begin
  -- SQL editor / service role (no signed-in user): allow everything
  if auth.uid() is null then return new; end if;
  if auth.uid() = old.student_id then
    if old.status = 'approved' then
      raise exception 'Approved reports cannot be edited';
    end if;
    new.status := 'submitted';
    new.reviewer_comment := old.reviewer_comment;
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
    new.industry_comment := old.industry_comment;
    new.industry_comment_by := old.industry_comment_by;
    new.industry_comment_at := old.industry_comment_at;
  elsif not public.is_admin() then
    new.type := old.type; new.period_no := old.period_no;
    new.period_start := old.period_start; new.period_end := old.period_end;
    new.summary := old.summary; new.challenges := old.challenges; new.lessons := old.lessons;
    new.dept_section := old.dept_section; new.project := old.project;
    new.student_id := old.student_id;
    select industry_supervisor_id into ind from public.students where id = old.student_id;
    if old.type = 'monthly' and ind = auth.uid() then
      -- industry supervisor on a monthly summary: only the additional comment
      new.status := old.status; new.reviewer_comment := old.reviewer_comment;
      new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
      new.industry_comment_by := auth.uid(); new.industry_comment_at := now();
    else
      new.industry_comment := old.industry_comment;
      new.industry_comment_by := old.industry_comment_by;
      new.industry_comment_at := old.industry_comment_at;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger reports_guard before update on public.reports
for each row execute function public.guard_report();

-- =====================================================================
--  ROW LEVEL SECURITY
-- =====================================================================
alter table public.profiles    enable row level security;
alter table public.students    enable row level security;
alter table public.log_entries enable row level security;
alter table public.reports     enable row level security;
alter table public.evaluations enable row level security;
alter table public.comments    enable row level security;
alter table public.assessments enable row level security;

-- PROFILES: every signed-in user can read names/roles (needed to show
-- supervisor names and the admin assignment dropdowns); edit only yourself.
create policy "profiles read"   on public.profiles for select to authenticated using (true);
create policy "profiles update" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "profiles delete" on public.profiles for delete to authenticated using (public.is_admin());

-- STUDENTS
create policy "students read"   on public.students for select to authenticated using (public.can_view_student(id));
create policy "students update" on public.students for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "students insert" on public.students for insert to authenticated
  with check (id = auth.uid() or public.is_admin());

-- LOG ENTRIES
create policy "logs read"   on public.log_entries for select to authenticated using (public.can_view_student(student_id));
create policy "logs insert" on public.log_entries for insert to authenticated
  with check (student_id = auth.uid() and status = 'pending');
create policy "logs update" on public.log_entries for update to authenticated
  using (student_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.students s where s.id = student_id and s.industry_supervisor_id = auth.uid()));
create policy "logs delete" on public.log_entries for delete to authenticated
  using ((student_id = auth.uid() and status <> 'approved') or public.is_admin());

-- REPORTS: weekly reviewed by industry supervisor, monthly by school supervisor
-- (industry supervisor may add the 'additional comment' on monthly summaries; trigger limits fields)
create policy "reports read"   on public.reports for select to authenticated using (public.can_view_student(student_id));
create policy "reports insert" on public.reports for insert to authenticated
  with check (student_id = auth.uid() and status = 'submitted');
create policy "reports update" on public.reports for update to authenticated
  using (student_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.students s where s.id = student_id and (
              s.industry_supervisor_id = auth.uid() or
              (type = 'monthly' and s.school_supervisor_id   = auth.uid()))));
create policy "reports delete" on public.reports for delete to authenticated
  using ((student_id = auth.uid() and status <> 'approved') or public.is_admin());

-- EVALUATIONS: readable by everyone who can see the student; written by the matching supervisor
create policy "evals read"   on public.evaluations for select to authenticated using (public.can_view_student(student_id));
create policy "evals insert" on public.evaluations for insert to authenticated
  with check (evaluator_id = auth.uid() and evaluator_role = public.my_role() and public.is_supervisor_of(student_id));
create policy "evals update" on public.evaluations for update to authenticated
  using (evaluator_id = auth.uid() or public.is_admin());
create policy "evals delete" on public.evaluations for delete to authenticated using (public.is_admin());

-- COMMENTS
create policy "comments read"   on public.comments for select to authenticated using (public.can_view_student(student_id));
create policy "comments insert" on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_view_student(student_id));
create policy "comments delete" on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- ASSESSMENTS (scoring sheet): everyone involved can read; only admins / committee write
create policy "assess read"  on public.assessments for select to authenticated using (public.can_view_student(student_id));
create policy "assess write" on public.assessments for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
--  DATA API ACCESS (required on Supabase projects created after 30 May 2026,
--  where new tables are no longer exposed automatically). Signed-in users get
--  table access; Row Level Security above still decides WHICH rows they see.
--  Signed-out visitors (anon) get nothing.
-- =====================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.students, public.log_entries, public.reports,
  public.evaluations, public.comments, public.assessments
to authenticated;
revoke all on
  public.profiles, public.students, public.log_entries, public.reports,
  public.evaluations, public.comments, public.assessments
from anon;
grant execute on function public.my_role(), public.is_admin(),
  public.can_view_student(uuid), public.is_supervisor_of(uuid) to authenticated;

-- =====================================================================
--  AFTER RUNNING: make yourself an admin (replace the email), e.g.
--    update public.profiles set role = 'admin' where email = 'you@example.com';
--  (Run that in the SQL editor — it bypasses the role-protection trigger
--   because the SQL editor runs as the database owner.)
-- =====================================================================


-- ===================== CONTENT QUALITY CHECKS (same as migration-003) =====================

-- Does the text look like random typing or a placeholder?
create or replace function public.simo_is_junk(t text) returns boolean
language plpgsql immutable as $$
declare w text; letters text; total int := 0; bad int := 0;
begin
  if t is null or btrim(t) = '' then return false; end if;
  if lower(btrim(t)) in ('test','testing','nil','none','null','undefined','na','n/a','nothing','xxx','xx','x','abc','abcd',
                         'qwerty','asdf','lorem','ipsum','idk','blah','foo','bar','sample','demo','dummy','aaa','aaaa','nill','nan','.','-','?')
    then return true; end if;
  if btrim(t) !~ '[A-Za-z]' then return true; end if;
  for w in select x from regexp_split_to_table(btrim(t), '\s+') as x loop
    if w ~ '[0-9]' then continue; end if;                       -- codes, years
    letters := lower(regexp_replace(w, '[^A-Za-z]', '', 'g'));
    if length(letters) < 4 then continue; end if;
    if regexp_replace(w, '[^A-Za-z]', '', 'g') ~ '^[A-Z]{2,6}s?$' then continue; end if;   -- acronyms: HTML, NNPC
    total := total + 1;
    if letters !~ '[aeiouy]'                                    -- no vowels: "bjbbjjbj"
       or letters ~ '([a-z])\1\1'                               -- "aaaa"
       or letters ~ '[bcdfghjklmnpqrstvwxz]{6,}'
       or letters ~ '(qwer|asdf|zxcv|hjkl|uiop|sdfgh|dfghj|fghjk|lkjh|poiu|mnbv)'
       or letters ~ '^(.{1,3})\1{2,}$'                          -- "jbjbjb"
    then bad := bad + 1; end if;
  end loop;
  if total = 0 then return false; end if;
  return (total <= 3 and bad > 0) or (bad::numeric / total >= 0.25);
end $$;

create or replace function public.simo_words(t text) returns int
language sql immutable as $$ select coalesce(array_length(regexp_split_to_array(btrim(coalesce(t,'')), '\s+'), 1), 0) * (btrim(coalesce(t,'')) <> '')::int $$;

create or replace function public.simo_reject(msg text) returns void
language plpgsql as $$ begin raise exception using errcode = '23514', message = msg; end $$;

-- a value counts as "changed" on insert, or on update when it differs from before
create or replace function public.simo_changed(newv text, oldv text, op text) returns boolean
language sql immutable as $$ select op = 'INSERT' or newv is distinct from oldv $$;

-- ---------------------------------------------------------------- profiles
create or replace function public.simo_check_profile() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and public.simo_changed(new.full_name, old.full_name, tg_op) and
     (public.simo_words(regexp_replace(new.full_name, '^(Dr|Engr|Prof|Mr|Mrs|Ms|Arc|Barr|Pharm|Rev)\.?\s+', '', 'i')) < 2
      or new.full_name ~ '[0-9]' or public.simo_is_junk(new.full_name)) then
    perform public.simo_reject('Full name must be a real first name and surname.');
  end if;
  if public.simo_changed(new.phone, case when tg_op = 'UPDATE' then old.phone end, tg_op) and coalesce(new.phone,'') <> ''
     and regexp_replace(new.phone, '[\s\-()]', '', 'g') !~ '^(\+?234|0)[789][01][0-9]{8}$' then
    perform public.simo_reject('Enter a valid Nigerian phone number.');
  end if;
  if tg_op = 'UPDATE' and public.simo_changed(new.job_title, old.job_title, tg_op) and public.simo_is_junk(new.job_title) then
    perform public.simo_reject('Position / job title does not look like real words.');
  end if;
  if tg_op = 'UPDATE' and public.simo_changed(new.organisation, old.organisation, tg_op) and public.simo_is_junk(new.organisation) then
    perform public.simo_reject('Organization / department does not look like real words.');
  end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.profiles;
create trigger simo_quality before insert or update on public.profiles for each row execute function public.simo_check_profile();

-- ---------------------------------------------------------------- students
create or replace function public.simo_check_student() returns trigger
language plpgsql as $$
declare k text; nv text; ov text;
begin
  if tg_op = 'UPDATE' and public.simo_changed(new.matric_no, old.matric_no, tg_op) and coalesce(new.matric_no,'') <> ''
     and (new.matric_no !~ '[0-9]' or new.matric_no !~ '^[A-Za-z0-9][A-Za-z0-9/\-. ]{3,29}$') then
    perform public.simo_reject('Matric number must be 4–30 characters and contain digits.');
  end if;
  foreach k in array array['institution','faculty','department','course','company_name','company_sector','company_address','products','org_structure'] loop
    nv := to_jsonb(new) ->> k;
    ov := case when tg_op = 'UPDATE' then to_jsonb(old) ->> k end;
    if public.simo_changed(nv, ov, tg_op) and public.simo_is_junk(nv) then
      perform public.simo_reject(replace(initcap(replace(k, '_', ' ')), 'Org ', 'Organization ') || ' does not look like real words.');
    end if;
  end loop;
  if new.start_date is not null and new.end_date is not null
     and (tg_op = 'INSERT' or new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date)
     and (new.end_date - new.start_date < 28 or new.end_date - new.start_date > 366) then
    perform public.simo_reject('Training must last between 4 weeks and 12 months.');
  end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.students;
create trigger simo_quality before insert or update on public.students for each row execute function public.simo_check_student();

-- ---------------------------------------------------------------- log entries
create or replace function public.simo_check_log() returns trigger
language plpgsql as $$
begin
  if public.simo_changed(new.activities, case when tg_op = 'UPDATE' then old.activities end, tg_op) then
    if public.simo_is_junk(new.activities) then perform public.simo_reject('Activities do not look like real words.'); end if;
    if not new.absent and (public.simo_words(new.activities) < 8 or length(btrim(new.activities)) < 40) then
      perform public.simo_reject('Describe the day''s activities in at least 8 words.'); end if;
    if new.absent and public.simo_words(new.activities) < 3 then
      perform public.simo_reject('Give a reason for the absence (at least 3 words).'); end if;
  end if;
  if public.simo_changed(new.supervisor_comment, case when tg_op = 'UPDATE' then old.supervisor_comment end, tg_op)
     and public.simo_is_junk(new.supervisor_comment) then
    perform public.simo_reject('The comment does not look like real words.');
  end if;
  if not new.absent and (tg_op = 'INSERT' or new.hours is distinct from old.hours) and (new.hours < 1 or new.hours > 16) then
    perform public.simo_reject('Hours worked must be between 1 and 16.');
  end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.log_entries;
create trigger simo_quality before insert or update on public.log_entries for each row execute function public.simo_check_log();

-- ---------------------------------------------------------------- reports
create or replace function public.simo_check_report() returns trigger
language plpgsql as $$
declare need int;
begin
  if public.simo_changed(new.summary, case when tg_op = 'UPDATE' then old.summary end, tg_op) then
    if public.simo_is_junk(new.summary) then perform public.simo_reject('The summary does not look like real words.'); end if;
    need := (case when new.type = 'monthly' then 50 else 25 end);
    if public.simo_words(new.summary) < need then
      perform public.simo_reject(format('A %s summary needs at least %s words.', new.type, need));
    end if;
  end if;
  if (public.simo_changed(new.challenges, case when tg_op = 'UPDATE' then old.challenges end, tg_op) and public.simo_is_junk(new.challenges))
     or (public.simo_changed(new.lessons, case when tg_op = 'UPDATE' then old.lessons end, tg_op) and public.simo_is_junk(new.lessons))
     or (public.simo_changed(new.dept_section, case when tg_op = 'UPDATE' then old.dept_section end, tg_op) and public.simo_is_junk(new.dept_section))
     or (public.simo_changed(new.project, case when tg_op = 'UPDATE' then old.project end, tg_op) and public.simo_is_junk(new.project))
     or (public.simo_changed(new.reviewer_comment, case when tg_op = 'UPDATE' then old.reviewer_comment end, tg_op) and public.simo_is_junk(new.reviewer_comment))
     or (public.simo_changed(new.industry_comment, case when tg_op = 'UPDATE' then old.industry_comment end, tg_op) and public.simo_is_junk(new.industry_comment)) then
    perform public.simo_reject('Some of the report text does not look like real words.');
  end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.reports;
create trigger simo_quality before insert or update on public.reports for each row execute function public.simo_check_report();

-- ---------------------------------------------------------------- evaluations & messages
create or replace function public.simo_check_eval() returns trigger
language plpgsql as $$
begin
  if public.simo_changed(new.remarks, case when tg_op = 'UPDATE' then old.remarks end, tg_op)
     and (public.simo_is_junk(new.remarks) or public.simo_words(new.remarks) < 10) then
    perform public.simo_reject('Evaluation remarks need at least 10 real words.');
  end if;
  if public.simo_changed(new.overall_comment, case when tg_op = 'UPDATE' then old.overall_comment end, tg_op) and public.simo_is_junk(new.overall_comment) then
    perform public.simo_reject('The overall comment does not look like real words.');
  end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.evaluations;
create trigger simo_quality before insert or update on public.evaluations for each row execute function public.simo_check_eval();

create or replace function public.simo_check_comment() returns trigger
language plpgsql as $$
begin
  if length(btrim(coalesce(new.body,''))) < 2 or public.simo_is_junk(new.body) then
    perform public.simo_reject('The message does not look like real words.');
  end if;
  return new;
end $$;
drop trigger if exists simo_quality on public.comments;
create trigger simo_quality before insert or update on public.comments for each row execute function public.simo_check_comment();

-- the checks above run as the signed-in user, so they need permission to call the helpers
grant execute on function public.simo_is_junk(text), public.simo_words(text), public.simo_reject(text),
  public.simo_changed(text, text, text) to authenticated;


-- ===================== INVITATIONS + LIVE MESSAGING (same as migration-004) =====================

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
create policy "invites update" on public.invitations for update to authenticated
  using (student_id = auth.uid() or public.is_admin())
  with check ((student_id = auth.uid() and status in ('pending','cancelled') and accepted_by is null) or public.is_admin());

create or replace function public.invitation_preview(code text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('student_name', p.full_name, 'institution', s.institution,
                           'company_name', s.company_name, 'role', i.role, 'status', i.status)
  from public.invitations i
  join public.students s on s.id = i.student_id
  join public.profiles p on p.id = i.student_id
  where i.code = invitation_preview.code
$$;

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

create or replace function public.protect_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;   -- SQL editor / service role
  if public.is_admin() or current_setting('simo.accepting_invite', true) = 'on' then return new; end if;
  new.industry_supervisor_id := old.industry_supervisor_id;
  new.school_supervisor_id   := old.school_supervisor_id;
  return new;
end $$;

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

grant usage on schema public to anon, authenticated;
grant select, insert, update on public.invitations, public.message_reads to authenticated;
revoke all on public.invitations, public.message_reads from anon;
grant execute on function public.invitation_preview(text) to anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.simo_is_mash(text) to authenticated;
