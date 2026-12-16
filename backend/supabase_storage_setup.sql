-- Execute este script no SQL Editor do Supabase antes do deploy em produção.
-- Ele provisiona todos os buckets públicos usados pela API Go do Biblio-Talk:
--   1. book-covers      (espelhamento permanente de capas + upload manual)
--   2. note-attachments (fotos anexadas nas notas literárias)
--   3. user-media       (avatares, banners e capturas de tela de bug reports)
--
-- A API Go envia os arquivos usando SUPABASE_SERVICE_ROLE_KEY (que ignora RLS de escrita)
-- e serve as imagens diretamente via CDN público do Supabase (/storage/v1/object/public/...).

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('book-covers', 'book-covers', TRUE),
  ('note-attachments', 'note-attachments', TRUE),
  ('user-media', 'user-media', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "Leitura pública de book-covers" ON storage.objects;
CREATE POLICY "Leitura pública de book-covers"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'book-covers');

DROP POLICY IF EXISTS "Leitura pública de note-attachments" ON storage.objects;
CREATE POLICY "Leitura pública de note-attachments"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'note-attachments');

DROP POLICY IF EXISTS "Leitura pública de user-media" ON storage.objects;
CREATE POLICY "Leitura pública de user-media"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'user-media');
