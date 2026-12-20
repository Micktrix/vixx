-- Lydfilerne under audio/ i "theory" skal slettes først (fx i Supabase Studio).
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'theory';
