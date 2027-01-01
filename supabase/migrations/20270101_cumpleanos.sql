-- Regalo de cumpleaños del club: el cliente pone día y mes (nunca el año), y el equipo apunta cuándo se le da.
-- Aplicar antes de publicar el código. No borra ni cambia nada de lo que hay.

CREATE TABLE public.cumpleanos (
  customer_id uuid PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  dia smallint NOT NULL,
  mes smallint NOT NULL,
  puesto_el timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cumpleanos_fecha_check CHECK (mes BETWEEN 1 AND 12 AND dia BETWEEN 1 AND CASE WHEN mes = 2 THEN 29 WHEN mes IN (4, 6, 9, 11) THEN 30 ELSE 31 END)
);
CREATE TABLE public.regalos_cumpleanos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  dado_el date NOT NULL,
  nivel text NOT NULL,
  tope numeric(6,2) NOT NULL, -- lo que podía costar como mucho, en euros, el día que se dio
  dado_por uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX regalos_cumpleanos_cliente_idx ON public.regalos_cumpleanos (customer_id, dado_el DESC);
CREATE INDEX regalos_cumpleanos_dado_por_idx ON public.regalos_cumpleanos (dado_por);

-- Nadie entra en las tablas: todo pasa por las funciones de abajo.
ALTER TABLE public.cumpleanos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regalos_cumpleanos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cumpleanos, public.regalos_cumpleanos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cumpleanos, public.regalos_cumpleanos TO service_role;

-- Lo que puede costar el regalo de cada nivel, como mucho (coste de compra, sin IVA). Decidido por Luis el 1 ene 2027. El cliente no lo ve.
CREATE FUNCTION public.tope_regalo(nivel text) RETURNS numeric
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE nivel WHEN 'babilonia' THEN 6 WHEN 'versailles' THEN 4.5 WHEN 'alhambra' THEN 3 ELSE 2 END;
$$;

-- Las reglas, en un solo sitio. Se recoge desde el día del cumpleaños y durante los 30 siguientes.
-- Un regalo impide otro durante 300 días: cambiar la fecha no da un segundo regalo. El 29 de febrero se celebra el 28 si el año no es bisiesto.
-- Hace falta haber comprado algo en los últimos 12 meses: si no, bastaría con crear una cuenta para llevarse un regalo.
-- estado: sin_fecha, espera (aún no toca o ya pasó), sin_compra (le toca, pero no ha comprado), listo, dado (el de este cumpleaños ya se ha entregado).
CREATE FUNCTION public.estado_cumpleanos(cliente uuid, hoy date DEFAULT (now() AT TIME ZONE 'Europe/Madrid')::date) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE c public.cumpleanos; desde date; hasta date; ultimo date; compra numeric;
BEGIN
  SELECT coalesce(consumo_anual, 0) INTO compra FROM public.customers WHERE id = cliente;
  SELECT * INTO c FROM public.cumpleanos WHERE customer_id = cliente;
  SELECT max(dado_el) INTO ultimo FROM public.regalos_cumpleanos WHERE customer_id = cliente;
  IF c.customer_id IS NULL THEN RETURN jsonb_build_object('estado', 'sin_fecha', 'dado_el', ultimo); END IF;
  -- el último cumpleaños que ya ha llegado
  SELECT max(f) INTO desde FROM (
    SELECT (make_date(a, c.mes::int, 1) + least(c.dia::int, extract(day FROM make_date(a, c.mes::int, 1) + interval '1 month - 1 day')::int) - 1) AS f
    FROM unnest(ARRAY[extract(year FROM hoy)::int, extract(year FROM hoy)::int - 1]) a) x WHERE f <= hoy;
  hasta := desde + 30;
  RETURN jsonb_build_object('dia', c.dia, 'mes', c.mes, 'dado_el', ultimo, 'desde', desde, 'hasta', hasta,
    'estado', CASE WHEN hoy > hasta THEN 'espera' WHEN ultimo > hoy - 300 THEN 'dado' WHEN coalesce(compra, 0) <= 0 THEN 'sin_compra' ELSE 'listo' END);
END $$;

-- Lo que ve el cliente en Mi Tarjeta.
CREATE FUNCTION public.mi_cumpleanos() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.estado_cumpleanos(id) FROM public.customers WHERE auth_id = (SELECT auth.uid()) ORDER BY created_at LIMIT 1;
$$;

-- El cliente pone, cambia o quita (sin día ni mes) su fecha.
CREATE FUNCTION public.poner_cumpleanos(el_dia integer DEFAULT NULL, el_mes integer DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid()) ORDER BY created_at LIMIT 1);
BEGIN
  IF cliente IS NULL THEN RAISE EXCEPTION 'Sin cuenta' USING ERRCODE = '42501'; END IF;
  IF el_dia IS NULL AND el_mes IS NULL THEN DELETE FROM public.cumpleanos WHERE customer_id = cliente;
  ELSE
    INSERT INTO public.cumpleanos (customer_id, dia, mes) VALUES (cliente, el_dia, el_mes)
      ON CONFLICT (customer_id) DO UPDATE SET dia = excluded.dia, mes = excluded.mes, puesto_el = now();
  END IF;
  RETURN public.estado_cumpleanos(cliente);
END $$;

-- Para el equipo: a quién le toca hoy y a quién se le ha dado en los últimos 7 días (por si hay que deshacer).
CREATE FUNCTION public.regalos_cumpleanos_hoy() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE hoy date := (now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
  IF NOT public.es_administrador() THEN RAISE EXCEPTION 'Solo para administradores' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT jsonb_build_object(
    'listos', coalesce(jsonb_agg(x ORDER BY x->>'hasta', x->>'socio') FILTER (WHERE x->>'estado' = 'listo'), '[]'),
    'dados', coalesce(jsonb_agg(x ORDER BY x->>'dado_el' DESC, x->>'socio') FILTER (WHERE (x->>'dado_el')::date > hoy - 7), '[]'),
    'ano', (SELECT jsonb_build_object('regalos', count(*), 'coste', coalesce(sum(tope), 0)) FROM public.regalos_cumpleanos WHERE dado_el >= date_trunc('year', hoy)::date))
    FROM (SELECT public.estado_cumpleanos(c.id, hoy) || jsonb_build_object('socio', c.numero_socio, 'nombre', c.nombre, 'nivel', c.nivel_lealtad, 'tope', public.tope_regalo(c.nivel_lealtad)) AS x
      FROM public.customers c WHERE EXISTS (SELECT 1 FROM public.cumpleanos k WHERE k.customer_id = c.id)
        OR EXISTS (SELECT 1 FROM public.regalos_cumpleanos r WHERE r.customer_id = c.id AND r.dado_el > hoy - 7)) t);
END $$;

-- Apuntar la entrega, o deshacerla si ha sido un error. Devuelve 'ok' o por qué no se puede.
CREATE FUNCTION public.entregar_regalo_cumpleanos(el_socio text, deshacer boolean DEFAULT false) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cli public.customers; quien uuid; hoy date := (now() AT TIME ZONE 'Europe/Madrid')::date; e text;
BEGIN
  IF NOT public.es_administrador() THEN RAISE EXCEPTION 'Solo para administradores' USING ERRCODE = '42501'; END IF;
  SELECT * INTO cli FROM public.customers WHERE numero_socio = upper(btrim(el_socio)) FOR UPDATE; -- dos cajas a la vez: la segunda espera y ve el regalo dado
  IF NOT FOUND THEN RETURN 'sin_socio'; END IF;
  IF deshacer THEN
    DELETE FROM public.regalos_cumpleanos WHERE id = (SELECT id FROM public.regalos_cumpleanos WHERE customer_id = cli.id AND dado_el > hoy - 7 ORDER BY created_at DESC LIMIT 1);
    RETURN CASE WHEN FOUND THEN 'ok' ELSE 'nada' END;
  END IF;
  e := public.estado_cumpleanos(cli.id, hoy)->>'estado'; IF e <> 'listo' THEN RETURN e; END IF;
  SELECT id INTO quien FROM public.customers WHERE auth_id = (SELECT auth.uid()) ORDER BY created_at LIMIT 1;
  INSERT INTO public.regalos_cumpleanos (customer_id, dado_el, nivel, tope, dado_por) VALUES (cli.id, hoy, cli.nivel_lealtad, public.tope_regalo(cli.nivel_lealtad), quien);
  RETURN 'ok';
END $$;

REVOKE ALL ON FUNCTION public.tope_regalo(text), public.estado_cumpleanos(uuid, date), public.mi_cumpleanos(), public.poner_cumpleanos(integer, integer), public.regalos_cumpleanos_hoy(), public.entregar_regalo_cumpleanos(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mi_cumpleanos(), public.poner_cumpleanos(integer, integer), public.regalos_cumpleanos_hoy(), public.entregar_regalo_cumpleanos(text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.tope_regalo(text), public.estado_cumpleanos(uuid, date) TO service_role;
