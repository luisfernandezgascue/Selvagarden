-- El nivel cuenta lo comprado en los últimos 12 meses, no desde siempre. No cambia umbrales, descuentos ni puntos.
-- Aplicar antes de publicar el código. No borra nada.

-- Umbrales en un solo sitio de la base de datos. En la app están en src/lib/niveles.js y han de coincidir.
CREATE OR REPLACE FUNCTION public.nivel_por_consumo(consumo numeric) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN consumo >= 1500 THEN 'babilonia' WHEN consumo >= 600 THEN 'versailles' WHEN consumo >= 200 THEN 'alhambra' ELSE 'sin_nivel' END;
$$;

-- El disparador que ya existe sobre consumo_anual, ahora con esa función.
CREATE OR REPLACE FUNCTION public.update_nivel_lealtad() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.nivel_lealtad := public.nivel_por_consumo(NEW.consumo_anual);
  RETURN NEW;
END $$;

-- Solo cobros de verdad: el identificador del cobro lo pone el servidor, así que un pedido hecho desde el móvil no suma.
-- Lo comprado el 5 de enero cuenta hasta el 5 de enero siguiente, ese día incluido (hora de Madrid).
CREATE OR REPLACE FUNCTION public.consumo_12_meses(cliente uuid, hoy date DEFAULT (now() AT TIME ZONE 'Europe/Madrid')::date) RETURNS numeric
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(sum(o.total - o.devuelto), 0) FROM public.ordenes o
  WHERE o.customer_id = cliente AND o.square_payment_id IS NOT NULL AND NOT o.prueba
    AND o.created_at >= ((hoy - interval '12 months')::date::timestamp AT TIME ZONE 'Europe/Madrid');
$$;

-- Quién sube y quién baja, para saber si el club funciona. La tabla ya existía, sin usar.
CREATE OR REPLACE FUNCTION public.anotar_cambio_de_nivel() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.nivel_historial (customer_id, nivel_anterior, nivel_nuevo, consumo_al_momento, motivo)
    VALUES (NEW.id, OLD.nivel_lealtad, NEW.nivel_lealtad, NEW.consumo_anual, CASE WHEN NEW.consumo_anual > OLD.consumo_anual THEN 'sube' ELSE 'baja' END);
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_anotar_cambio_de_nivel AFTER UPDATE OF consumo_anual ON public.customers
  FOR EACH ROW WHEN (OLD.nivel_lealtad IS DISTINCT FROM NEW.nivel_lealtad) EXECUTE FUNCTION public.anotar_cambio_de_nivel();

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
  UPDATE public.customers SET consumo_anual = public.consumo_12_meses(cli.id), puntos = coalesce(puntos, 0) + ganados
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
  UPDATE public.customers SET consumo_anual = public.consumo_12_meses(cli.id), puntos = greatest(habia - quita, 0)
    WHERE id = cli.id; -- el nivel lo calcula el disparador que ya existe
  UPDATE public.customers SET descuento_activo = public.descuento_de_nivel(nivel_lealtad)
    WHERE id = cli.id RETURNING * INTO cli;
  IF cli.puntos <> habia THEN
    INSERT INTO public.loyalty_transactions (customer_id, orden_id, puntos_ganados, puntos_usados, balance_resultante, origen)
      VALUES (cli.id, o.id::text, greatest(cli.puntos - habia, 0), greatest(habia - cli.puntos, 0), cli.puntos, 'devolucion');
  END IF;
  RETURN jsonb_build_object('cambia', true, 'pedido', o.id, 'nivel', cli.nivel_lealtad, 'socio', cli.numero_socio);
END $$;

-- Una vez al día: lo que ya tiene más de 12 meses deja de contar. Devuelve solo a quien cambia de nivel, para corregir su ficha en la caja.
-- Las cuentas de prueba del equipo no se tocan. Repetirla no cambia nada.
CREATE OR REPLACE FUNCTION public.repasar_niveles(hoy date DEFAULT (now() AT TIME ZONE 'Europe/Madrid')::date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE quien uuid; antes public.customers; cli public.customers; r jsonb := '[]';
BEGIN
  FOR quien IN SELECT c.id FROM public.customers c WHERE NOT c.es_prueba AND coalesce(c.consumo_anual, 0) <> public.consumo_12_meses(c.id, hoy) ORDER BY c.id LOOP
    SELECT * INTO antes FROM public.customers WHERE id = quien FOR UPDATE;
    UPDATE public.customers SET consumo_anual = public.consumo_12_meses(quien, hoy) WHERE id = quien;
    UPDATE public.customers SET descuento_activo = public.descuento_de_nivel(nivel_lealtad) WHERE id = quien RETURNING * INTO cli;
    IF cli.nivel_lealtad IS DISTINCT FROM antes.nivel_lealtad THEN
      r := r || jsonb_build_object('square', cli.square_customer_id, 'nivel', cli.nivel_lealtad, 'socio', cli.numero_socio);
    END IF;
  END LOOP;
  RETURN r;
END $$;

REVOKE ALL ON FUNCTION public.nivel_por_consumo(numeric), public.consumo_12_meses(uuid, date), public.anotar_cambio_de_nivel(), public.repasar_niveles(date),
  public.registrar_venta_square(text, text, jsonb, numeric, timestamptz), public.anotar_devolucion_square(text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nivel_por_consumo(numeric), public.consumo_12_meses(uuid, date), public.repasar_niveles(date),
  public.registrar_venta_square(text, text, jsonb, numeric, timestamptz), public.anotar_devolucion_square(text, numeric) TO service_role;
