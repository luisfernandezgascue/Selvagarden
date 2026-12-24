-- Imágenes de «Diseña tu espacio»: la foto del cliente con el diseño puesto.

-- 1. Más etiquetas: medidas de jardineras, luz, alcance del goteo y cómo se ve el producto.
ALTER TABLE public.producto_etiquetas
  ADD COLUMN largo_cm    numeric CHECK (largo_cm > 0),
  ADD COLUMN ancho_cm    numeric CHECK (ancho_cm > 0),
  ADD COLUMN alto_cm     numeric CHECK (alto_cm > 0),
  ADD COLUMN cubre       numeric CHECK (cubre > 0),        -- goteo: macetas a las que llega; transformador: tiras que alimenta
  ADD COLUMN admite_luz  boolean NOT NULL DEFAULT false,
  ADD COLUMN visual      text,                             -- material, forma y color, para dibujarlo bien
  ADD COLUMN provisional boolean NOT NULL DEFAULT false;   -- precio y proveedor sin confirmar

-- 2. «en_web»: a falso, el producto queda en Shopify como borrador aunque se vea en la app.
ALTER TABLE public.products ADD COLUMN en_web boolean NOT NULL DEFAULT true;

-- 3. Una fila por imagen pedida: sirve para enseñarlas y para contar el límite. La foto original no se guarda.
CREATE TABLE public.diseno_imagenes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  diseno_id   uuid NOT NULL REFERENCES public.disenos(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  estado      text NOT NULL DEFAULT 'en_curso' CHECK (estado IN ('en_curso','lista','error')),
  propuesta   text NOT NULL CHECK (propuesta IN ('facil','vivir','todo_el_ano')),
  foto        smallint NOT NULL CHECK (foto BETWEEN 0 AND 3),
  noche       boolean NOT NULL DEFAULT false,
  huella      text NOT NULL,                               -- a qué versión del diseño corresponde
  ruta        text,
  modelo      text
);
CREATE INDEX diseno_imagenes_diseno_idx ON public.diseno_imagenes (diseno_id, created_at DESC);
CREATE INDEX diseno_imagenes_fecha_idx  ON public.diseno_imagenes (created_at);
CREATE INDEX diseno_imagenes_cliente_idx ON public.diseno_imagenes (customer_id);

ALTER TABLE public.diseno_imagenes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.diseno_imagenes FROM anon, authenticated;
GRANT ALL ON public.diseno_imagenes TO service_role;
GRANT SELECT ON public.diseno_imagenes TO authenticated;
CREATE POLICY imagenes_ver ON public.diseno_imagenes FOR SELECT TO authenticated
  USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));

-- 4. Carpeta privada: cada cliente solo ve y borra lo que cuelga de su carpeta.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('disenos', 'disenos', false, 8388608, ARRAY['image/png','image/jpeg','image/webp']);
CREATE POLICY disenos_imagenes_ver ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'disenos' AND (storage.foldername(name))[1] = (SELECT id::text FROM public.customers WHERE auth_id = (SELECT auth.uid())));
CREATE POLICY disenos_imagenes_borrar ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'disenos' AND (storage.foldername(name))[1] = (SELECT id::text FROM public.customers WHERE auth_id = (SELECT auth.uid())));
