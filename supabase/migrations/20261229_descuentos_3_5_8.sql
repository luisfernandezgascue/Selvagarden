-- Descuentos de nivel del 3, 5 y 8 % (antes 5, 10 y 15 %). Los umbrales y los puntos no cambian.
-- El porcentaje queda en un solo sitio de la base de datos. En la app está en src/lib/niveles.js y han de coincidir.
CREATE OR REPLACE FUNCTION public.descuento_de_nivel(nivel text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE nivel WHEN 'babilonia' THEN 8 WHEN 'versailles' THEN 5 WHEN 'alhambra' THEN 3 ELSE 0 END;
$$;
REVOKE ALL ON FUNCTION public.descuento_de_nivel(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.descuento_de_nivel(text) TO service_role;

CREATE OR REPLACE FUNCTION public.registrar_venta_square(pago text, cliente_square text, lineas jsonb, importe numeric, cuando timestamptz) RETURNS jsonb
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
  UPDATE public.customers SET descuento_activo = public.descuento_de_nivel(nivel_lealtad)
    WHERE id = cli.id RETURNING * INTO cli;
  IF ganados > 0 THEN
    INSERT INTO public.loyalty_transactions (customer_id, orden_id, puntos_ganados, puntos_usados, balance_resultante, origen)
      VALUES (cli.id, pedido::text, ganados, 0, cli.puntos, 'compra');
  END IF;
  RETURN jsonb_build_object('nuevo', true, 'pedido', pedido, 'puntos', ganados, 'nivel', cli.nivel_lealtad, 'socio', cli.numero_socio);
END $$;

CREATE OR REPLACE FUNCTION public.anotar_devolucion_square(pago text, total_devuelto numeric) RETURNS jsonb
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
  UPDATE public.customers SET descuento_activo = public.descuento_de_nivel(nivel_lealtad)
    WHERE id = cli.id RETURNING * INTO cli;
  IF cli.puntos <> habia THEN
    INSERT INTO public.loyalty_transactions (customer_id, orden_id, puntos_ganados, puntos_usados, balance_resultante, origen)
      VALUES (cli.id, o.id::text, greatest(cli.puntos - habia, 0), greatest(habia - cli.puntos, 0), cli.puntos, 'devolucion');
  END IF;
  RETURN jsonb_build_object('cambia', true, 'pedido', o.id, 'nivel', cli.nivel_lealtad, 'socio', cli.numero_socio);
END $$;

-- Quien ya tiene nivel pasa al porcentaje nuevo. No cambia su consumo, su nivel ni sus puntos.
UPDATE public.customers SET descuento_activo = public.descuento_de_nivel(nivel_lealtad) WHERE descuento_activo IS DISTINCT FROM public.descuento_de_nivel(nivel_lealtad);
