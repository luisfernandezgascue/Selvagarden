-- Devoluciones de caja: el pedido guarda lo devuelto y el cliente pierde ese consumo, su nivel y sus puntos.
-- Aplicar ANTES de publicar el código que la usa.

ALTER TABLE public.ordenes ADD COLUMN devuelto numeric(10,2) NOT NULL DEFAULT 0 CHECK (devuelto >= 0 AND devuelto <= total);

-- «total_devuelto» es lo devuelto hasta ahora de ese cobro, no lo de esta vez: repetir el aviso no resta dos veces.
-- Si Square anula una devolución, la cantidad baja y todo vuelve a su sitio.
CREATE FUNCTION public.anotar_devolucion_square(pago text, total_devuelto numeric) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.ordenes; cli public.customers; quien uuid; ahora numeric; quita integer; habia integer;
BEGIN
  IF total_devuelto IS NULL OR total_devuelto < 0 THEN RAISE EXCEPTION 'Devolución sin importe'; END IF;
  SELECT customer_id INTO quien FROM public.ordenes WHERE square_payment_id = pago;
  IF NOT FOUND THEN RAISE EXCEPTION 'Devolución de un cobro que no está guardado'; END IF;
  IF quien IS NOT NULL THEN SELECT * INTO cli FROM public.customers WHERE id = quien FOR UPDATE; END IF; -- primero el cliente, como al vender
  SELECT * INTO o FROM public.ordenes WHERE square_payment_id = pago FOR UPDATE;
  ahora := least(round(total_devuelto, 2), o.total);
  IF ahora = o.devuelto THEN RETURN jsonb_build_object('cambia', false); END IF;

  UPDATE public.ordenes SET devuelto = ahora, estado = CASE WHEN ahora >= total THEN 'cancelado' WHEN estado = 'cancelado' THEN 'confirmado' ELSE estado END WHERE id = o.id;
  IF cli.id IS NULL OR o.prueba THEN RETURN jsonb_build_object('cambia', true, 'pedido', o.id); END IF;

  quita := public.calculate_points(o.total - o.devuelto) - public.calculate_points(o.total - ahora); habia := coalesce(cli.puntos, 0);
  UPDATE public.customers SET consumo_anual = greatest(coalesce(consumo_anual, 0) - (ahora - o.devuelto), 0), puntos = greatest(habia - quita, 0)
    WHERE id = cli.id; -- el nivel lo calcula el disparador que ya existe
  UPDATE public.customers SET descuento_activo = CASE nivel_lealtad WHEN 'babilonia' THEN 15 WHEN 'versailles' THEN 10 WHEN 'alhambra' THEN 5 ELSE 0 END
    WHERE id = cli.id RETURNING * INTO cli;
  IF cli.puntos <> habia THEN
    INSERT INTO public.loyalty_transactions (customer_id, orden_id, puntos_ganados, puntos_usados, balance_resultante, origen)
      VALUES (cli.id, o.id::text, greatest(cli.puntos - habia, 0), greatest(habia - cli.puntos, 0), cli.puntos, 'devolucion');
  END IF;
  RETURN jsonb_build_object('cambia', true, 'pedido', o.id, 'nivel', cli.nivel_lealtad, 'socio', cli.numero_socio);
END $$;
REVOKE ALL ON FUNCTION public.anotar_devolucion_square(text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anotar_devolucion_square(text, numeric) TO service_role;

-- «Compró después»: igual que antes, pero sin contar lo devuelto.
CREATE OR REPLACE FUNCTION public.resumen_disenos(anio int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE desde timestamptz := make_timestamptz(anio, 1, 1, 0, 0, 0, 'Europe/Madrid'); hasta timestamptz := make_timestamptz(anio + 1, 1, 1, 0, 0, 0, 'Europe/Madrid'); r jsonb;
BEGIN
  IF coalesce((SELECT auth.role()), '') <> 'service_role' AND NOT public.es_administrador() THEN RAISE EXCEPTION 'Solo para administradores' USING ERRCODE = '42501'; END IF;
  WITH d AS (SELECT * FROM public.disenos WHERE created_at >= desde AND created_at < hasta),
  i AS (SELECT * FROM public.diseno_imagenes WHERE created_at >= desde AND created_at < hasta),
  primero AS (SELECT customer_id, min(created_at) AS cuando, count(*) AS disenos FROM d WHERE estado = 'lista' GROUP BY 1),
  compra AS (SELECT p.customer_id, count(*) AS pedidos, sum(o.total - o.devuelto) AS total FROM primero p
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
