-- Publicaciones ya enviadas a redes, para no duplicarlas.
CREATE TABLE IF NOT EXISTS public.social_posts (
  edicion text NOT NULL,
  canal text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (edicion, canal)
);
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
