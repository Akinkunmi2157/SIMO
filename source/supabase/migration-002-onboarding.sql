-- =====================================================================
--  SIMO migration 002 — fields used by the account setup wizard.
--  Run this ONCE in Supabase -> SQL Editor if you already ran schema.sql
--  before this update. (Safe to run more than once.)
-- =====================================================================
alter table public.profiles add column if not exists job_title   text default '';
alter table public.profiles add column if not exists institution text default '';
