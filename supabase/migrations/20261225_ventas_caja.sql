-- Ventas de caja: se guardan todas, también sin cliente, y cada cobro entra una sola vez.
-- Además, los pedidos de las cuentas de prueba quedan marcados y no cuentan en informes ni en puntos.
-- Aplicar ANTES de publicar el código que la usa.

ALTER TABLE public.ordenes ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.ordenes
  ADD COLUMN canal text NOT NULL DEFAULT 'app' CHECK (canal IN ('app','tienda','web','b2b','glovo')),
  ADD COLUMN square_payment_id text UNIQUE,
  ADD COLUMN prueba boolean NOT NULL DEFAULT false;
CREATE INDEX ordenes_cliente_idx ON public.ordenes (customer_id, created_at DESC);

ALTER TABLE public.customers ADD COLUMN es_prueba boolean NOT NULL DEFAULT false;
UPDATE public.customers SET es_prueba = true WHERE es_admin IS TRUE; -- las cuentas con las que prueba el equipo

-- La marca de prueba la pone la base de datos, no la app.
CREATE FUNCTION public.marcar_pedido_prueba() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.prueba := coalesce((SELECT c.es_prueba FROM public.customers c WHERE c.id = NEW.customer_id), false);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.marcar_pedido_prueba() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_marcar_pedido_prueba BEFORE INSERT ON public.ordenes FOR EACH ROW EXECUTE FUNCTION public.marcar_pedido_prueba();
UPDATE public.ordenes o SET prueba = true FROM public.customers c WHERE c.id = o.customer_id AND c.es_prueba;

-- Desde la app solo se escriben estos campos; el canal y el cobro los pone el servidor.
REVOKE INSERT, UPDATE, DELETE ON public.ordenes FROM authenticated;
GRANT INSERT (customer_id, items, total, estado) ON public.ordenes TO authenticated;

-- Un cobro de Square, entero o nada: pedido, consumo, nivel y puntos a la vez.
-- Si el cobro ya estaba, no cambia nada y lo dice.
CREATE FUNCTION public.registrar_venta_square(pago text, cliente_square text, lineas jsonb, importe numeric, cuando timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cli public.customers; pedido uuid; ganados integer := 0;
BEGIN
  IF coalesce(pago, '') = '' OR importe IS NULL OR importe <= 0 THEN RAISE EXCEPTION 'Cobro sin identificador o sin importe'; END IF;
  IF cliente_square IS NOT NULL THEN
    SELECT * INTO cli FROM public.customers WHERE square_customer_id = cliente_square FOR UPDATE;
  END IF;

  INSERT INTO public.ordenes (customer_id, items, total, estado, canal, square_payment_id, created_at)
    VALUES (cli.id, lineas, importe, 'confirmado', 'tienda', pago, coalesce(cuando, now()))
    ON CONFLICT (square_payment_id) DO NOTHING RETURNING id INTO pedido;
  IF pedido IS NULL THEN RETURN jsonb_build_object('nuevo', false); END IF;
  IF cli.id IS NULL OR cli.es_prueba THEN RETURN jsonb_build_object('nuevo', true, 'pedido', pedido, 'puntos', 0); END IF;

  ganados := public.calculate_points(importe);
  UPDATE public.customers SET consumo_anual = coalesce(consumo_anual, 0) + importe, puntos = coalesce(puntos, 0) + ganados
    WHERE id = cli.id; -- el nivel lo calcula el disparador que ya existe
  UPDATE public.customers SET descuento_activo = CASE nivel_lealtad WHEN 'babilonia' THEN 15 WHEN 'versailles' THEN 10 WHEN 'alhambra' THEN 5 ELSE 0 END
    WHERE id = cli.id RETURNING * INTO cli;
  IF ganados > 0 THEN
    INSERT INTO public.loyalty_transactions (customer_id, orden_id, puntos_ganados, puntos_usados, balance_resultante, origen)
      VALUES (cli.id, pedido::text, ganados, 0, cli.puntos, 'compra');
  END IF;
  RETURN jsonb_build_object('nuevo', true, 'pedido', pedido, 'puntos', ganados, 'nivel', cli.nivel_lealtad, 'socio', cli.numero_socio);
END $$;
REVOKE ALL ON FUNCTION public.registrar_venta_square(text, text, jsonb, numeric, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_venta_square(text, text, jsonb, numeric, timestamptz) TO service_role;

-- «Compró después»: igual que antes, pero sin contar los pedidos de prueba.
CREATE OR REPLACE FUNCTION public.resumen_disenos(anio int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE desde timestamptz := make_timestamptz(anio, 1, 1, 0, 0, 0, 'Europe/Madrid'); hasta timestamptz := make_timestamptz(anio + 1, 1, 1, 0, 0, 0, 'Europe/Madrid'); r jsonb;
BEGIN
  IF coalesce((SELECT auth.role()), '') <> 'service_role' AND NOT public.es_administrador() THEN RAISE EXCEPTION 'Solo para administradores' USING ERRCODE = '42501'; END IF;
  WITH d AS (SELECT * FROM public.disenos WHERE created_at >= desde AND created_at < hasta),
  i AS (SELECT * FROM public.diseno_imagenes WHERE created_at >= desde AND created_at < hasta),
  primero AS (SELECT customer_id, min(created_at) AS cuando, count(*) AS disenos FROM d WHERE estado = 'lista' GROUP BY 1),
  compra AS (SELECT p.customer_id, count(*) AS pedidos, sum(o.total) AS total FROM primero p
    JOIN public.ordenes o ON o.customer_id = p.customer_id AND o.estado <> 'cancelado' AND NOT o.prueba AND o.created_at > p.cuando AND o.created_at < p.cuando + interval '180 days' GROUP BY 1),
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
