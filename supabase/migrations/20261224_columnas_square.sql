-- Columnas propias para los identificadores de Square.
-- Hasta ahora se guardaban en bc_item_id (reservado para Business Central)
-- y en customers.shopify_customer_id (reservado para Shopify).
-- Las columnas antiguas no se vacían aquí.
BEGIN;

ALTER TABLE public.products  ADD COLUMN IF NOT EXISTS square_item_id     text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS square_customer_id text;

-- Sin parar este aviso, copiar los enlaces mandaría cada producto a Shopify
-- y cambiaría allí su título por el nombre corto de Supabase.
ALTER TABLE public.products DISABLE TRIGGER "shopify-sync";
UPDATE public.products  SET square_item_id     = bc_item_id          WHERE square_item_id     IS NULL AND bc_item_id          IS NOT NULL;
ALTER TABLE public.products ENABLE TRIGGER "shopify-sync";
UPDATE public.customers SET square_customer_id = shopify_customer_id WHERE square_customer_id IS NULL AND shopify_customer_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS customers_square_customer_id_key ON public.customers (square_customer_id);
CREATE INDEX        IF NOT EXISTS products_square_item_id_idx      ON public.products  (square_item_id);

COMMENT ON COLUMN public.products.square_item_id      IS 'Identificador del artículo en Square. Lo escribe api/sync-pos.';
COMMENT ON COLUMN public.customers.square_customer_id IS 'Identificador del cliente en Square. Lo escribe api/sync-pos.';

COMMIT;
