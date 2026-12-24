-- Favoritos: qué productos guarda cada cliente. Cada uno ve y toca solo los suyos.
CREATE TABLE IF NOT EXISTS public.favoritos (
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  product_id  uuid NOT NULL REFERENCES public.products(id)  ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, product_id)
);
CREATE INDEX IF NOT EXISTS favoritos_product_id_idx ON public.favoritos (product_id);

ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.favoritos FROM anon, authenticated;
GRANT SELECT, DELETE ON public.favoritos TO authenticated;
GRANT INSERT (customer_id, product_id) ON public.favoritos TO authenticated;
GRANT ALL ON public.favoritos TO service_role;

CREATE POLICY favoritos_ver    ON public.favoritos FOR SELECT TO authenticated
  USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));
CREATE POLICY favoritos_poner  ON public.favoritos FOR INSERT TO authenticated
  WITH CHECK (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));
CREATE POLICY favoritos_quitar ON public.favoritos FOR DELETE TO authenticated
  USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));
