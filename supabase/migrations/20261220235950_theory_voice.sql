-- Naturlig stemme (trin E12 f, 20. dec. 2026, Michael): lydfiler (mp3) fra Azure AI Speech (EU, stemmen Christel)
-- til teoriens lektionssider og påstande. Filerne ligger i fillageret "theory" under audio/ med tekstens hash som navn,
-- så samme tekst kun laves én gang, og en rettet tekst får en ny fil. Kun serveren tilgår dem (tidsbegrænsede links).
-- Rollback: supabase/rollback/20261220235950_theory_voice.down.sql
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/mpeg']
where id = 'theory';
