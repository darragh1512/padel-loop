-- UNDO for 20261206140000_corporate_enquiries.sql
-- Removes the corporate enquiries table.
-- WARNING: deletes every enquiry received. Copy them from the founders'
-- dashboard first if any have come in. Run the founders-area undo first if
-- that's applied (its dashboard reads this table). Safe to run twice.

drop trigger if exists trg_limit_corporate_enquiries on public.corporate_enquiries;
drop function if exists public.limit_corporate_enquiries();
drop table if exists public.corporate_enquiries;
