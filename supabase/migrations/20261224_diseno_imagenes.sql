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

-- 5. Lo que cuesta cada uso de la IA, en dólares, y el tope al año.
ALTER TABLE public.disenos         ADD COLUMN coste numeric NOT NULL DEFAULT 0 CHECK (coste >= 0);
ALTER TABLE public.diseno_imagenes ADD COLUMN coste numeric NOT NULL DEFAULT 0 CHECK (coste >= 0);
CREATE TABLE public.diseno_ajustes (
  id         boolean PRIMARY KEY DEFAULT true CHECK (id),        -- una sola fila
  tope_anual numeric NOT NULL DEFAULT 300 CHECK (tope_anual >= 0),
  avisos     text[]  NOT NULL DEFAULT '{}'                       -- los ya enviados: «2027-50», «2027-80»…
);
INSERT INTO public.diseno_ajustes DEFAULT VALUES;
ALTER TABLE public.diseno_ajustes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.diseno_ajustes FROM anon, authenticated;
GRANT ALL ON public.diseno_ajustes TO service_role;
GRANT SELECT, UPDATE (tope_anual) ON public.diseno_ajustes TO authenticated;
CREATE POLICY ajustes_ver     ON public.diseno_ajustes FOR SELECT TO authenticated USING ((SELECT public.es_administrador()));
CREATE POLICY ajustes_cambiar ON public.diseno_ajustes FOR UPDATE TO authenticated USING ((SELECT public.es_administrador())) WITH CHECK ((SELECT public.es_administrador()));

-- 6. Resumen para el equipo. «Compró después»: el mismo cliente, en la app o en caja con su ficha, en los 180 días siguientes a su primer diseño del año.
CREATE FUNCTION public.resumen_disenos(anio int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE desde timestamptz := make_timestamptz(anio, 1, 1, 0, 0, 0, 'Europe/Madrid'); hasta timestamptz := make_timestamptz(anio + 1, 1, 1, 0, 0, 0, 'Europe/Madrid'); r jsonb;
BEGIN
  IF coalesce((SELECT auth.role()), '') <> 'service_role' AND NOT public.es_administrador() THEN RAISE EXCEPTION 'Solo para administradores' USING ERRCODE = '42501'; END IF;
  WITH d AS (SELECT * FROM public.disenos WHERE created_at >= desde AND created_at < hasta),
  i AS (SELECT * FROM public.diseno_imagenes WHERE created_at >= desde AND created_at < hasta),
  primero AS (SELECT customer_id, min(created_at) AS cuando, count(*) AS disenos FROM d WHERE estado = 'lista' GROUP BY 1),
  compra AS (SELECT p.customer_id, count(*) AS pedidos, sum(o.total) AS total FROM primero p
    JOIN public.ordenes o ON o.customer_id = p.customer_id AND o.estado <> 'cancelado' AND o.created_at > p.cuando AND o.created_at < p.cuando + interval '180 days' GROUP BY 1),
  meses AS (SELECT m, (SELECT count(*) FROM d WHERE estado = 'lista' AND extract(month FROM created_at AT TIME ZONE 'Europe/Madrid') = m) AS disenos,
    (SELECT count(*) FROM i WHERE estado = 'lista' AND extract(month FROM created_at AT TIME ZONE 'Europe/Madrid') = m) AS imagenes,
    coalesce((SELECT sum(coste) FROM d WHERE extract(month FROM created_at AT TIME ZONE 'Europe/Madrid') = m), 0) + coalesce((SELECT sum(coste) FROM i WHERE extract(month FROM created_at AT TIME ZONE 'Europe/Madrid') = m), 0) AS coste
    FROM generate_series(1, 12) m)
  SELECT jsonb_build_object(
    'tope', (SELECT tope_anual FROM public.diseno_ajustes),
    'disenos', (SELECT count(*) FROM d WHERE estado = 'lista'), 'imagenes', (SELECT count(*) FROM i WHERE estado = 'lista'),
    'clientes', (SELECT count(*) FROM primero), 'compradores', (SELECT count(*) FROM compra), 'ventas', coalesce((SELECT sum(total) FROM compra), 0),
    'coste', (SELECT coalesce(sum(coste), 0) FROM meses),
    'meses', (SELECT jsonb_agg(jsonb_build_object('mes', m, 'disenos', disenos, 'imagenes', imagenes, 'coste', coste) ORDER BY m) FROM meses WHERE disenos > 0 OR coste > 0),
    'ultimos', (SELECT jsonb_agg(x ORDER BY x->>'fecha' DESC) FROM (
      SELECT jsonb_build_object('id', d.id, 'fecha', d.created_at, 'cliente', c.nombre, 'socio', c.numero_socio, 'espacio', d.respuestas->>'espacio', 'municipio', d.respuestas->'lugar'->>'municipio',
        'medidas', d.respuestas->'medidas', 'imagenes', (SELECT count(*) FROM i WHERE i.diseno_id = d.id AND i.estado = 'lista'), 'compro', coalesce((SELECT total FROM compra WHERE compra.customer_id = d.customer_id), 0)) AS x
      FROM d JOIN public.customers c ON c.id = d.customer_id WHERE d.estado = 'lista' ORDER BY d.created_at DESC LIMIT 40) t)
  ) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.resumen_disenos(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resumen_disenos(int) TO authenticated, service_role;
