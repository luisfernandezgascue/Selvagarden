-- Fotos con IA: cuántas tiene cada persona según dónde vive y si ha comprado, qué cuestan de verdad y cuándo se paran.
-- Necesita 20261225_uso_ia y 20261226_1_mis_plantas. Aplicar ANTES de publicar el código que la usa.
-- Las funciones anteriores (anotar_uso_ia, devolver_uso_ia) se quedan: las usa la versión publicada hasta que se cambie.

ALTER TABLE public.uso_ia
  ADD COLUMN coste numeric(12,6) NOT NULL DEFAULT 0 CHECK (coste >= 0),  -- dólares, como lo cobran
  ADD COLUMN grupo text CHECK (grupo IN ('equipo','compra','navarra','cerca','resto','sin_cp'));
CREATE INDEX uso_ia_persona_idx ON public.uso_ia (auth_id, dia);

-- Una sola fila. La cambia el administrador desde la app: Yo, Administración, Fotos con IA.
CREATE TABLE public.ia_ajustes (
  id              boolean PRIMARY KEY DEFAULT true CHECK (id),
  encendida       boolean NOT NULL DEFAULT true,
  tope_mes        numeric NOT NULL DEFAULT 30 CHECK (tope_mes BETWEEN 0 AND 1000),
  compra_dia      smallint NOT NULL DEFAULT 10 CHECK (compra_dia BETWEEN 0 AND 100),
  navarra_mes     smallint NOT NULL DEFAULT 5  CHECK (navarra_mes BETWEEN 0 AND 100),
  cerca_mes       smallint NOT NULL DEFAULT 3  CHECK (cerca_mes BETWEEN 0 AND 100),
  resto_mes       smallint NOT NULL DEFAULT 2  CHECK (resto_mes BETWEEN 0 AND 100),
  total_dia       smallint NOT NULL DEFAULT 200 CHECK (total_dia BETWEEN 0 AND 5000),
  total_dia_lejos smallint NOT NULL DEFAULT 40  CHECK (total_dia_lejos BETWEEN 0 AND 5000),
  avisos          text[] NOT NULL DEFAULT '{}'
);
INSERT INTO public.ia_ajustes DEFAULT VALUES;
ALTER TABLE public.ia_ajustes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ia_ajustes FROM anon, authenticated;
GRANT ALL ON public.ia_ajustes TO service_role;
GRANT SELECT, UPDATE (encendida, tope_mes) ON public.ia_ajustes TO authenticated;
CREATE POLICY ia_ajustes_ver     ON public.ia_ajustes FOR SELECT TO authenticated USING ((SELECT public.es_administrador()));
CREATE POLICY ia_ajustes_cambiar ON public.ia_ajustes FOR UPDATE TO authenticated USING ((SELECT public.es_administrador())) WITH CHECK ((SELECT public.es_administrador()));

-- En qué grupo está una persona. «Compra» es un cobro de verdad: un pedido de la app sin pagar no cuenta.
CREATE FUNCTION public.grupo_ia(quien uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((
    SELECT CASE
      WHEN coalesce(c.consumo_anual, 0) > 0 OR EXISTS (SELECT 1 FROM public.ordenes o WHERE o.customer_id = c.id AND o.canal <> 'app' AND o.estado <> 'cancelado' AND NOT o.prueba) THEN 'compra'
      WHEN c.codigo_postal IS NULL THEN 'sin_cp'
      WHEN left(c.codigo_postal, 2) = '31' THEN 'navarra'
      WHEN left(c.codigo_postal, 2) IN ('01','20','22','26','50') THEN 'cerca'
      ELSE 'resto' END
    FROM public.customers c WHERE c.auth_id = quien ORDER BY c.created_at LIMIT 1), 'sin_cp');
$$;

-- Lo que le queda a una persona y en qué escalón de gasto estamos. No cambia nada.
-- Escalones según lo gastado este mes: 80 % del tope, foto más pequeña y menos fotos fuera de Navarra;
-- 100 %, solo quien ha comprado; 150 %, nadie. El equipo no tiene límite, salvo que se apague.
CREATE FUNCTION public.saldo_ia(quien uuid, equipo boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.ia_ajustes; hoy date := (now() AT TIME ZONE 'Europe/Madrid')::date; mes date := date_trunc('month', now() AT TIME ZONE 'Europe/Madrid')::date;
  g text; gasto numeric; parte numeric; maximo integer; usadas integer; hoy_todos integer; hoy_lejos integer; motivo text := 'ok';
BEGIN
  SELECT * INTO a FROM public.ia_ajustes;
  g := CASE WHEN equipo THEN 'equipo' ELSE public.grupo_ia(quien) END;
  SELECT coalesce(sum(coste), 0) INTO gasto FROM public.uso_ia WHERE dia >= mes;
  parte := CASE WHEN a.tope_mes > 0 THEN gasto / a.tope_mes ELSE 9 END;
  IF NOT a.encendida THEN RETURN jsonb_build_object('motivo', 'parada', 'grupo', g, 'quedan', 0, 'maximo', 0, 'periodo', 'mes', 'lado', 2000, 'parte', round(parte, 4)); END IF;
  IF equipo THEN RETURN jsonb_build_object('motivo', 'ok', 'grupo', g, 'quedan', 99, 'maximo', 99, 'periodo', 'dia', 'lado', 2000, 'parte', round(parte, 4)); END IF;

  maximo := CASE g WHEN 'compra' THEN a.compra_dia WHEN 'navarra' THEN a.navarra_mes WHEN 'cerca' THEN a.cerca_mes ELSE a.resto_mes END;
  IF parte >= 0.8 AND g NOT IN ('compra','navarra') THEN maximo := least(maximo, 1); END IF;
  SELECT coalesce(sum(u.veces), 0) INTO usadas FROM public.uso_ia u WHERE u.auth_id = quien AND u.dia >= CASE WHEN g = 'compra' THEN hoy ELSE mes END;
  SELECT coalesce(sum(u.veces) FILTER (WHERE u.grupo IS DISTINCT FROM 'equipo'), 0), coalesce(sum(u.veces) FILTER (WHERE u.grupo IN ('cerca','resto','sin_cp')), 0)
    INTO hoy_todos, hoy_lejos FROM public.uso_ia u WHERE u.dia = hoy;
  motivo := CASE
    WHEN parte >= 1.5 THEN 'parada'
    WHEN parte >= 1 AND g <> 'compra' THEN 'reservada'
    WHEN usadas >= maximo THEN CASE WHEN g = 'compra' THEN 'dia' ELSE 'mes' END
    WHEN hoy_todos >= a.total_dia OR (g IN ('cerca','resto','sin_cp') AND hoy_lejos >= a.total_dia_lejos) THEN 'tienda'
    ELSE 'ok' END;
  RETURN jsonb_build_object('motivo', motivo, 'grupo', g, 'quedan', CASE WHEN motivo = 'ok' THEN maximo - usadas ELSE 0 END, 'maximo', maximo,
    'periodo', CASE WHEN g = 'compra' THEN 'dia' ELSE 'mes' END, 'lado', CASE WHEN parte >= 0.8 THEN 1200 ELSE 2000 END, 'parte', round(parte, 4));
END $$;

-- Apunta una foto si cabe y reserva su coste máximo (3 céntimos). Así el tope aguanta aunque la consulta se quede a medias.
CREATE FUNCTION public.pedir_foto_ia(quien uuid, que text, equipo boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s jsonb; hoy date := (now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('uso_ia')); -- de una en una, para que dos a la vez no se salten el límite
  s := public.saldo_ia(quien, equipo);
  IF s->>'motivo' <> 'ok' THEN RETURN s; END IF;
  INSERT INTO public.uso_ia AS u (dia, auth_id, funcion, grupo, coste) VALUES (hoy, quien, que, s->>'grupo', 0.03)
    ON CONFLICT (dia, auth_id, funcion) DO UPDATE SET veces = u.veces + 1, coste = u.coste + 0.03, grupo = excluded.grupo;
  RETURN s || jsonb_build_object('dia', hoy, 'quedan', (s->>'quedan')::int - 1);
END $$;

-- Cambia la reserva por lo que ha costado de verdad. Si ha fallado, no le gasta la foto a la persona.
-- costado a NULL: no se sabe lo que ha costado, y se queda la reserva. Devuelve la parte del tope antes y después.
CREATE FUNCTION public.cerrar_foto_ia(quien uuid, que text, cuando date, costado numeric, valida boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE tope numeric; gasto numeric; antes numeric;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('uso_ia'));
  UPDATE public.uso_ia u SET coste = greatest(u.coste - 0.03 + coalesce(costado, 0.03), 0), veces = CASE WHEN valida THEN u.veces ELSE greatest(u.veces - 1, 0) END
    WHERE u.dia = cuando AND u.auth_id = quien AND u.funcion = que;
  SELECT tope_mes INTO tope FROM public.ia_ajustes;
  SELECT coalesce(sum(coste), 0) INTO gasto FROM public.uso_ia WHERE dia >= date_trunc('month', now() AT TIME ZONE 'Europe/Madrid')::date;
  RETURN jsonb_build_object('gasto', gasto, 'tope', tope);
END $$;

-- Lo que ve cada persona en la app: cuántas fotos le quedan. Solo la suya.
CREATE FUNCTION public.mis_fotos_ia() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN (SELECT auth.uid()) IS NULL THEN NULL ELSE public.saldo_ia((SELECT auth.uid()), public.es_administrador()) - 'parte' - 'lado' END;
$$;

-- Lo que ve el administrador: fotos, personas y coste real de cada mes.
CREATE FUNCTION public.resumen_fotos_ia(anio integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.ia_ajustes; mes date := date_trunc('month', now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
  IF coalesce((SELECT auth.role()), '') <> 'service_role' AND NOT public.es_administrador() THEN RAISE EXCEPTION 'Solo para administradores' USING ERRCODE = '42501'; END IF;
  SELECT * INTO a FROM public.ia_ajustes;
  RETURN jsonb_build_object('encendida', a.encendida, 'tope_mes', a.tope_mes, 'avisos', a.avisos,
    'gasto_mes', (SELECT coalesce(sum(coste), 0) FROM public.uso_ia WHERE dia >= mes),
    'fotos_mes', (SELECT coalesce(sum(veces), 0) FROM public.uso_ia WHERE dia >= mes),
    'fotos_hoy', (SELECT coalesce(sum(veces), 0) FROM public.uso_ia WHERE dia = (now() AT TIME ZONE 'Europe/Madrid')::date),
    'grupos', (SELECT coalesce(jsonb_agg(x ORDER BY x.fotos DESC), '[]') FROM (SELECT coalesce(grupo, 'sin_cp') AS grupo, sum(veces) AS fotos, count(DISTINCT auth_id) AS personas, sum(coste) AS coste FROM public.uso_ia WHERE dia >= mes GROUP BY 1) x),
    'meses', (SELECT coalesce(jsonb_agg(x ORDER BY x.mes), '[]') FROM (SELECT extract(month FROM dia)::int AS mes, sum(veces) AS fotos, count(DISTINCT auth_id) AS personas, sum(coste) AS coste FROM public.uso_ia WHERE extract(year FROM dia) = anio GROUP BY 1) x));
END $$;

REVOKE ALL ON FUNCTION public.grupo_ia(uuid), public.saldo_ia(uuid, boolean), public.pedir_foto_ia(uuid, text, boolean), public.cerrar_foto_ia(uuid, text, date, numeric, boolean),
  public.mis_fotos_ia(), public.resumen_fotos_ia(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.saldo_ia(uuid, boolean), public.pedir_foto_ia(uuid, text, boolean), public.cerrar_foto_ia(uuid, text, date, numeric, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.mis_fotos_ia(), public.resumen_fotos_ia(integer) TO authenticated, service_role;
