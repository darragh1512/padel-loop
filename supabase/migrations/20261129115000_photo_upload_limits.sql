-- Photo uploads: images only, up to 5 MB.
--
-- The avatars bucket had no size or file-type limit, so a player could upload
-- any file of any size into their own folder. The app already shrinks photos to
-- well under 1 MB before uploading; this makes Supabase refuse anything else.
-- Existing photos are untouched. Re-running is safe.
--
-- Run order: after 20261129110000_security_fixes.sql. No pre-flight.

update storage.buckets
set file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']
where id = 'avatars';

-- Show the result, so you can see it worked.
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars';
