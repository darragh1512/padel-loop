-- READ-ONLY security check for Padel Loop. Safe to run: it changes nothing.
-- Paste into the Supabase SQL editor, run it, and send the results to Claude.
-- It shows, for every table, whether access rules are switched on and what
-- each rule allows, plus the rules on photo storage.

-- 1) Every table, and whether access rules (row level security) are on.
select c.relname as table_name,
       c.relrowsecurity as rules_switched_on,
       (select count(*) from pg_policy p where p.polrelid = c.oid) as number_of_rules
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relrowsecurity, c.relname;

-- 2) Every rule on every table: who it's for, what it allows, and its test.
select c.relname as table_name,
       p.polname as rule_name,
       case p.polcmd when 'r' then 'read' when 'a' then 'add' when 'w' then 'change'
                     when 'd' then 'delete' when '*' then 'everything' end as allows,
       array(select rolname from pg_roles where oid = any(p.polroles)) as for_who,
       pg_get_expr(p.polqual, p.polrelid) as which_rows,
       pg_get_expr(p.polwithcheck, p.polrelid) as new_rows_must_pass
from pg_policy p
join pg_class c on c.oid = p.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
order by c.relname, p.polcmd, p.polname;

-- 3) Rules on photo storage.
select p.polname as rule_name,
       case p.polcmd when 'r' then 'read' when 'a' then 'add' when 'w' then 'change'
                     when 'd' then 'delete' when '*' then 'everything' end as allows,
       array(select rolname from pg_roles where oid = any(p.polroles)) as for_who,
       pg_get_expr(p.polqual, p.polrelid) as which_rows,
       pg_get_expr(p.polwithcheck, p.polrelid) as new_rows_must_pass
from pg_policy p
where p.polrelid = 'storage.objects'::regclass
order by p.polname;

-- 4) Database functions that anyone signed in can call and that run with full
--    access ("security definer"). Each one must check who's calling.
select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as takes
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'execute')
order by p.proname;
