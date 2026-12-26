-- =====================================================================
--  SIMO migration 003 — content quality checks in the database.
--  The app already checks every form. These checks make sure nothing
--  slips through by calling the API directly: keyboard mashing
--  ("bjbbjjbj"), placeholder text ("test", "nil"), invalid phone numbers
--  and matric numbers, and log entries / reports that are far too short.
--
--  They only run when a value is added or CHANGED, so existing rows and
--  routine updates (e.g. a supervisor approving an old entry) are not blocked.
--  Safe to run more than once.
-- =====================================================================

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
