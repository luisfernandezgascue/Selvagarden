-- Notificaciones push: un aviso al día como mucho con lo que les toca a las plantas.
-- «push_subscriptions» ya existía, vacía y sin usar. Aplicar ANTES de publicar el código que la usa.

-- Un móvil es de una sola cuenta, y solo se admiten los servicios de avisos de Apple, Google, Mozilla y Microsoft:
-- el servidor escribe en esa dirección, así que no puede ser cualquiera.
ALTER TABLE public.push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_customer_id_endpoint_key;
ALTER TABLE public.push_subscriptions
  ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint),
  ADD CONSTRAINT push_subscriptions_endpoint_check CHECK (length(endpoint) <= 1000 AND endpoint ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  ADD CONSTRAINT push_subscriptions_claves_check CHECK (p256dh ~ '^[A-Za-z0-9_=-]{80,100}$' AND auth_key ~ '^[A-Za-z0-9_=-]{16,40}$');
CREATE INDEX push_subscriptions_cliente_idx ON public.push_subscriptions (customer_id);
DROP POLICY IF EXISTS push_all ON public.push_subscriptions;
DROP POLICY IF EXISTS push_ins ON public.push_subscriptions;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;
GRANT SELECT, DELETE ON public.push_subscriptions TO authenticated; -- apuntarse, con la función de abajo
CREATE POLICY push_ver    ON public.push_subscriptions FOR SELECT TO authenticated USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));
CREATE POLICY push_quitar ON public.push_subscriptions FOR DELETE TO authenticated USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));

-- Apunta este móvil a la cuenta que ha entrado. Si antes era de otra cuenta, deja de serlo.
CREATE FUNCTION public.apuntar_avisos(direccion text, clave text, secreto text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid()) ORDER BY created_at LIMIT 1);
BEGIN
  IF cliente IS NULL THEN RAISE EXCEPTION 'Sin cuenta' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = direccion;
  INSERT INTO public.push_subscriptions (customer_id, endpoint, p256dh, auth_key) VALUES (cliente, direccion, clave, secreto);
  DELETE FROM public.push_subscriptions WHERE id IN (SELECT id FROM public.push_subscriptions WHERE customer_id = cliente ORDER BY created_at DESC OFFSET 5);
END $$;

-- Cuándo se le avisó y cuándo miró sus plantas por última vez.
CREATE TABLE public.avisos_cliente (
  customer_id uuid PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  enviado_el  date,
  visto_el    date,
  sin_abrir   smallint NOT NULL DEFAULT 0 CHECK (sin_abrir BETWEEN 0 AND 100),
  prueba_el   timestamptz
);
ALTER TABLE public.avisos_cliente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.avisos_cliente FROM anon, authenticated;
GRANT ALL ON public.avisos_cliente TO service_role;
GRANT SELECT ON public.avisos_cliente TO authenticated; -- escribir, solo con la función de abajo
CREATE POLICY avisos_ver ON public.avisos_cliente FOR SELECT TO authenticated USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));

-- Hoy ha mirado sus plantas: se le sigue avisando con normalidad.
CREATE FUNCTION public.anotar_visto() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.avisos_cliente (customer_id, visto_el)
    SELECT id, (now() AT TIME ZONE 'Europe/Madrid')::date FROM public.customers WHERE auth_id = (SELECT auth.uid()) ORDER BY created_at LIMIT 1
    ON CONFLICT (customer_id) DO UPDATE SET visto_el = excluded.visto_el;
$$;

-- ¿Se le puede avisar hoy? Lo apunta y dice que sí una sola vez al día, aunque se pregunte dos veces a la vez.
-- Si no abre los avisos se le escribe menos: tras 3 seguidos, cada 3 días; tras 6, una vez por semana.
CREATE FUNCTION public.reservar_aviso(cliente uuid, hoy date) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.avisos_cliente; n integer; espera integer;
BEGIN
  INSERT INTO public.avisos_cliente (customer_id) VALUES (cliente) ON CONFLICT DO NOTHING;
  SELECT * INTO a FROM public.avisos_cliente WHERE customer_id = cliente FOR UPDATE;
  n := CASE WHEN a.enviado_el IS NULL OR a.visto_el >= a.enviado_el THEN 0 ELSE least(a.sin_abrir + 1, 100) END;
  espera := CASE WHEN n < 3 THEN 1 WHEN n < 6 THEN 3 ELSE 7 END;
  IF a.enviado_el IS NOT NULL AND a.enviado_el + espera > hoy THEN RETURN false; END IF;
  UPDATE public.avisos_cliente SET enviado_el = hoy, sin_abrir = n WHERE customer_id = cliente;
  RETURN true;
END $$;

-- El aviso de prueba, como mucho uno cada 20 segundos.
CREATE FUNCTION public.reservar_prueba(quien uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := (SELECT id FROM public.customers WHERE auth_id = quien ORDER BY created_at LIMIT 1); listo uuid;
BEGIN
  IF cliente IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.avisos_cliente (customer_id) VALUES (cliente) ON CONFLICT DO NOTHING;
  UPDATE public.avisos_cliente SET prueba_el = now() WHERE customer_id = cliente AND (prueba_el IS NULL OR prueba_el < now() - interval '20 seconds') RETURNING customer_id INTO listo;
  RETURN listo;
END $$;

-- La pareja de claves con la que el servidor firma los avisos. La crea él solo la primera vez; no la ve ni la copia nadie.
CREATE TABLE public.claves_servidor (
  nombre    text PRIMARY KEY,
  publica   text NOT NULL,
  privada   text NOT NULL,
  creada_el timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.claves_servidor ENABLE ROW LEVEL SECURITY; -- sin reglas: solo la usa el servidor
REVOKE ALL ON public.claves_servidor FROM anon, authenticated;
GRANT SELECT, INSERT ON public.claves_servidor TO service_role;

REVOKE ALL ON FUNCTION public.apuntar_avisos(text, text, text), public.anotar_visto(), public.reservar_aviso(uuid, date), public.reservar_prueba(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apuntar_avisos(text, text, text), public.anotar_visto() TO authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_aviso(uuid, date), public.reservar_prueba(uuid) TO service_role;
