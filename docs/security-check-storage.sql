-- READ-ONLY check of photo storage. Safe to run: it changes nothing.
-- Shows each storage bucket's settings and every rule on stored files.

-- 1) The buckets: public or not, size limit, allowed file types.
select id as bucket, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

-- 2) Every rule on stored files: who it's for, what it allows, and its test.
select p.polname as rule_name,
       case p.polcmd when 'r' then 'read' when 'a' then 'add' when 'w' then 'change'
                     when 'd' then 'delete' when '*' then 'everything' end as allows,
       array(select rolname from pg_roles where oid = any(p.polroles)) as for_who,
       pg_get_expr(p.polqual, p.polrelid) as which_files,
       pg_get_expr(p.polwithcheck, p.polrelid) as new_files_must_pass
from pg_policy p
where p.polrelid = 'storage.objects'::regclass
order by p.polname;
