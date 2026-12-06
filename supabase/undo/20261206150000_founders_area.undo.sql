-- UNDO for 20261206150000_founders_area.sql
-- Removes the founders' area functions and the approved-founders list.
-- Nothing else changes: /admin/dashboard and every player's data stay.
-- Safe to run twice.

drop function if exists public.founder_set_enquiry_status(bigint, text);
drop function if exists public.founder_overview(integer);
drop function if exists public.is_founder();
drop table if exists public.founder_access;
