-- «Casa compartida»: varias personas cuidan las mismas plantas, cada una con su cuenta.
-- Las plantas y los sitios pasan a ser de una casa. customer_id sigue diciendo quién añadió la planta o quién hizo el cuidado.
-- Solo se comparte la casa: ni pedidos, ni puntos, ni nivel, ni email, ni teléfono.
-- Aplicar ANTES de publicar el código que la usa. La app anterior sigue funcionando igual con esto puesto.

-- ─── Casas, quién vive en cada una y las invitaciones ───
CREATE TABLE public.casas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_postal text CHECK (codigo_postal ~ '^(0[1-9]|[1-4][0-9]|5[0-2])[0-9]{3}$'),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.casa_miembros (
  customer_id uuid PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE, -- una casa por persona
  casa_id     uuid NOT NULL REFERENCES public.casas(id) ON DELETE CASCADE,
  dueno       boolean NOT NULL DEFAULT true,                                      -- invita y puede sacar a los demás
  desde       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX casa_miembros_casa_idx ON public.casa_miembros (casa_id);
-- La invitación existe mientras vale: al usarla o anularla se borra. Del código solo se guarda la huella.
CREATE TABLE public.casa_codigos (
  huella     text PRIMARY KEY,
  casa_id    uuid NOT NULL REFERENCES public.casas(id) ON DELETE CASCADE,
  creado_por uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  caduca     timestamptz NOT NULL DEFAULT now() + interval '48 hours'
);
CREATE INDEX casa_codigos_casa_idx ON public.casa_codigos (casa_id);
CREATE INDEX casa_codigos_persona_idx ON public.casa_codigos (creado_por);
CREATE TABLE public.casa_intentos ( -- códigos fallidos de cada persona en la última hora
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  cuando      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX casa_intentos_idx ON public.casa_intentos (customer_id, cuando);

ALTER TABLE public.casas         ENABLE ROW LEVEL SECURITY; -- sin reglas: solo se llega con las funciones de abajo
ALTER TABLE public.casa_miembros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.casa_codigos  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.casa_intentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.casas, public.casa_miembros, public.casa_codigos, public.casa_intentos FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.casas, public.casa_miembros, public.casa_codigos, public.casa_intentos TO service_role;

-- La casa de una persona. Cada cliente tiene la suya desde que se da de alta; si faltara, se crea.
CREATE FUNCTION public.casa_de(cliente uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c uuid;
BEGIN
  SELECT casa_id INTO c FROM public.casa_miembros WHERE customer_id = cliente;
  IF c IS NOT NULL THEN RETURN c; END IF;
  INSERT INTO public.casas (codigo_postal) SELECT codigo_postal FROM public.customers WHERE id = cliente RETURNING id INTO c;
  IF c IS NULL THEN RAISE EXCEPTION 'Sin cuenta' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.casa_miembros (customer_id, casa_id) VALUES (cliente, c) ON CONFLICT (customer_id) DO NOTHING;
  IF NOT FOUND THEN -- dos peticiones a la vez: vale la primera
    DELETE FROM public.casas WHERE id = c;
    SELECT casa_id INTO c FROM public.casa_miembros WHERE customer_id = cliente;
  END IF;
  RETURN c;
END $$;
CREATE FUNCTION public.casa_al_alta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN PERFORM public.casa_de(NEW.id); RETURN NULL; END $$;
CREATE TRIGGER trg_casa_al_alta AFTER INSERT ON public.customers FOR EACH ROW EXECUTE FUNCTION public.casa_al_alta();
SELECT count(public.casa_de(id)) AS casas_creadas FROM public.customers;
-- Quién soy y cuál es mi casa. Las usan las reglas de acceso.
CREATE FUNCTION public.yo() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid());
$$;
CREATE FUNCTION public.mi_casa() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.casa_id FROM public.casa_miembros m JOIN public.customers c ON c.id = m.customer_id WHERE c.auth_id = (SELECT auth.uid());
$$;

-- ─── Las plantas y los sitios, de la casa ───
ALTER TABLE public.zonas_cliente   ADD COLUMN casa_id uuid REFERENCES public.casas(id) ON DELETE CASCADE;
ALTER TABLE public.plantas_cliente ADD COLUMN casa_id uuid REFERENCES public.casas(id) ON DELETE CASCADE,
  ADD COLUMN version integer NOT NULL DEFAULT 1; -- sube con cada cambio: así dos personas a la vez no se pisan
UPDATE public.zonas_cliente   SET casa_id = public.casa_de(customer_id);
UPDATE public.plantas_cliente SET casa_id = public.casa_de(customer_id);
ALTER TABLE public.zonas_cliente   ALTER COLUMN casa_id SET NOT NULL;
ALTER TABLE public.plantas_cliente ALTER COLUMN casa_id SET NOT NULL;

ALTER TABLE public.plantas_cliente DROP CONSTRAINT plantas_cliente_zona_id_customer_id_fkey;
ALTER TABLE public.cuidados_hechos DROP CONSTRAINT cuidados_hechos_planta_id_customer_id_fkey, DROP CONSTRAINT cuidados_hechos_customer_id_fkey;
ALTER TABLE public.zonas_cliente   DROP CONSTRAINT zonas_cliente_id_customer_id_key, ADD CONSTRAINT zonas_cliente_id_casa_id_key UNIQUE (id, casa_id);
ALTER TABLE public.plantas_cliente DROP CONSTRAINT plantas_cliente_id_customer_id_key,
  DROP CONSTRAINT plantas_cliente_baja_por_check, ADD CONSTRAINT plantas_cliente_baja_por_check CHECK (baja_por IN ('muerta','regalada','otra','repetida')),
  -- una planta no se puede poner en un sitio de otra casa; si el sitio cambia de casa, sus plantas van con él
  ADD CONSTRAINT plantas_cliente_zona_id_casa_id_fkey FOREIGN KEY (zona_id, casa_id) REFERENCES public.zonas_cliente (id, casa_id) ON UPDATE CASCADE ON DELETE SET NULL (zona_id);
ALTER TABLE public.cuidados_hechos ALTER COLUMN customer_id DROP NOT NULL, -- si alguien borra su cuenta, el riego se queda sin nombre
  ADD CONSTRAINT cuidados_hechos_planta_id_fkey   FOREIGN KEY (planta_id)   REFERENCES public.plantas_cliente(id) ON DELETE CASCADE,
  ADD CONSTRAINT cuidados_hechos_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;
DROP INDEX public.plantas_cliente_zona_idx;
CREATE INDEX plantas_cliente_zona_idx ON public.plantas_cliente (zona_id, casa_id);
CREATE INDEX plantas_cliente_casa_idx ON public.plantas_cliente (casa_id);
CREATE INDEX zonas_cliente_casa_idx   ON public.zonas_cliente (casa_id);

-- La casa la pone siempre la base de datos, nunca el móvil.
CREATE FUNCTION public.poner_casa() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN NEW.casa_id := public.casa_de(NEW.customer_id); RETURN NEW; END $$;
CREATE TRIGGER trg_poner_casa BEFORE INSERT ON public.zonas_cliente   FOR EACH ROW EXECUTE FUNCTION public.poner_casa();
CREATE TRIGGER trg_poner_casa BEFORE INSERT ON public.plantas_cliente FOR EACH ROW EXECUTE FUNCTION public.poner_casa();
CREATE FUNCTION public.subir_version() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.version := OLD.version + 1; RETURN NEW; END $$;
CREATE TRIGGER trg_subir_version BEFORE UPDATE ON public.plantas_cliente FOR EACH ROW EXECUTE FUNCTION public.subir_version();

-- El código postal lo escribe cada uno en su ficha; la casa se queda con el de quien vive solo, o con el primero que haya.
CREATE FUNCTION public.cp_a_la_casa() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.casas k SET codigo_postal = NEW.codigo_postal FROM public.casa_miembros m
    WHERE m.customer_id = NEW.id AND k.id = m.casa_id AND (k.codigo_postal IS NULL OR (SELECT count(*) FROM public.casa_miembros x WHERE x.casa_id = k.id) = 1);
  RETURN NULL;
END $$;
CREATE TRIGGER trg_cp_a_la_casa AFTER UPDATE OF codigo_postal ON public.customers FOR EACH ROW EXECUTE FUNCTION public.cp_a_la_casa();

-- ─── Reglas de acceso: «lo de mi casa» en lugar de «lo mío» ───
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['zonas_cliente','plantas_cliente','cuidados_hechos'] LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', t || '_ver', t);
    EXECUTE format('DROP POLICY %I ON public.%I', t || '_poner', t);
    EXECUTE format('DROP POLICY %I ON public.%I', t || '_quitar', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['zonas_cliente','plantas_cliente'] LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', t || '_cambiar', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (casa_id = (SELECT public.mi_casa()))', t || '_ver', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (customer_id = (SELECT public.yo()) AND casa_id = (SELECT public.mi_casa()))', t || '_poner', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (casa_id = (SELECT public.mi_casa())) WITH CHECK (casa_id = (SELECT public.mi_casa()))', t || '_cambiar', t);
  END LOOP;
END $$;
CREATE POLICY zonas_cliente_quitar   ON public.zonas_cliente   FOR DELETE TO authenticated USING (casa_id = (SELECT public.mi_casa()));
CREATE POLICY plantas_cliente_quitar ON public.plantas_cliente FOR DELETE TO authenticated USING (casa_id = (SELECT public.mi_casa()) AND customer_id = (SELECT public.yo()));
-- La historia se ve si se ve la planta. Cada uno apunta con su nombre y solo deshace lo suyo.
CREATE POLICY cuidados_hechos_ver    ON public.cuidados_hechos FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.plantas_cliente p WHERE p.id = planta_id));
CREATE POLICY cuidados_hechos_poner  ON public.cuidados_hechos FOR INSERT TO authenticated WITH CHECK (customer_id = (SELECT public.yo()) AND EXISTS (SELECT 1 FROM public.plantas_cliente p WHERE p.id = planta_id));
CREATE POLICY cuidados_hechos_quitar ON public.cuidados_hechos FOR DELETE TO authenticated USING (customer_id = (SELECT public.yo()));

-- Las fotos de las plantas de mi casa. La ruta no cambia: carpeta de quien añadió la planta.
CREATE OR REPLACE FUNCTION public.es_foto_de_mi_planta(ruta text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.plantas_cliente p WHERE p.casa_id = (SELECT public.mi_casa()) AND ruta = p.customer_id::text || '/' || p.id::text || '.jpg');
$$;

-- ─── Compartir, entrar, salir ───
-- De los demás solo se ve el nombre de pila. Si no hay nombre de verdad (un trozo de email), no se enseña.
CREATE FUNCTION public.nombre_de_pila(cliente uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN n = '' OR n ~ '[@0-9._]' THEN 'Alguien' ELSE left(n, 24) END FROM (SELECT coalesce(split_part(btrim(nombre), ' ', 1), '') AS n FROM public.customers WHERE id = cliente) x;
$$;
CREATE FUNCTION public.huella_codigo(codigo text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT encode(sha256(convert_to(regexp_replace(upper(coalesce(codigo, '')), '[^A-Z0-9]', '', 'g'), 'UTF8')), 'hex');
$$;

-- Mi casa: quién vive en ella y cuántas invitaciones hay sin usar.
CREATE FUNCTION public.ver_casa() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('id', k.id, 'cp', k.codigo_postal, 'dueno', yo.dueno,
    'miembros', (SELECT jsonb_agg(jsonb_build_object('id', m.customer_id, 'nombre', public.nombre_de_pila(m.customer_id), 'dueno', m.dueno, 'yo', m.customer_id = yo.customer_id,
        'plantas', (SELECT count(*) FROM public.plantas_cliente p WHERE p.casa_id = k.id AND p.customer_id = m.customer_id AND p.baja_el IS NULL)) ORDER BY m.dueno DESC, m.desde)
      FROM public.casa_miembros m WHERE m.casa_id = k.id),
    'invitaciones', (SELECT count(*) FROM public.casa_codigos c WHERE c.casa_id = k.id AND c.caduca > now()))
  FROM public.casa_miembros yo JOIN public.casas k ON k.id = yo.casa_id WHERE yo.customer_id = (SELECT public.yo());
$$;

-- Un código de 6 caracteres sin O, 0, I ni 1. Para una persona y 48 horas. Solo invita quien creó la casa.
CREATE FUNCTION public.invitar_a_casa() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := public.yo(); casa uuid; letras text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; azar bytea; codigo text; hasta timestamptz;
BEGIN
  IF cliente IS NULL THEN RETURN jsonb_build_object('error', 'cuenta'); END IF;
  PERFORM pg_advisory_xact_lock(hashtext('casas'));
  casa := public.casa_de(cliente);
  IF NOT (SELECT dueno FROM public.casa_miembros WHERE customer_id = cliente) THEN RETURN jsonb_build_object('error', 'dueno'); END IF;
  DELETE FROM public.casa_codigos WHERE caduca <= now();
  IF (SELECT count(*) FROM public.casa_miembros WHERE casa_id = casa) + (SELECT count(*) FROM public.casa_codigos WHERE casa_id = casa) >= 6 THEN RETURN jsonb_build_object('error', 'llena'); END IF;
  LOOP
    azar := uuid_send(gen_random_uuid()); -- los 6 primeros bytes son al azar del todo
    SELECT string_agg(substr(letras, (get_byte(azar, i) & 31) + 1, 1), '' ORDER BY i) INTO codigo FROM generate_series(0, 5) i;
    INSERT INTO public.casa_codigos (huella, casa_id, creado_por) VALUES (public.huella_codigo(codigo), casa, cliente) ON CONFLICT DO NOTHING RETURNING caduca INTO hasta;
    EXIT WHEN hasta IS NOT NULL;
  END LOOP;
  RETURN jsonb_build_object('codigo', codigo, 'caduca', hasta);
END $$;
CREATE FUNCTION public.anular_invitaciones() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.casa_codigos WHERE casa_id = (SELECT m.casa_id FROM public.casa_miembros m WHERE m.customer_id = (SELECT public.yo()) AND m.dueno);
$$;

-- Usar un código. Sin «aceptar» solo dice de quién es la casa y cuántas plantas tiene. Cinco fallos por hora y persona.
CREATE FUNCTION public.entrar_en_casa(codigo text, aceptar boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := public.yo(); c public.casa_codigos; vieja uuid; z public.zonas_cliente; igual uuid; libre text; n integer; r jsonb;
BEGIN
  IF cliente IS NULL THEN RETURN jsonb_build_object('error', 'cuenta'); END IF;
  PERFORM pg_advisory_xact_lock(hashtext('casas')); -- de una en una: dos personas no gastan el mismo código
  DELETE FROM public.casa_intentos WHERE customer_id = cliente AND cuando < now() - interval '1 hour';
  IF (SELECT count(*) FROM public.casa_intentos WHERE customer_id = cliente) >= 5 THEN RETURN jsonb_build_object('error', 'intentos'); END IF;
  SELECT * INTO c FROM public.casa_codigos WHERE huella = public.huella_codigo(codigo) AND caduca > now();
  IF c.huella IS NULL THEN
    INSERT INTO public.casa_intentos (customer_id) VALUES (cliente);
    RETURN jsonb_build_object('error', 'codigo');
  END IF;
  vieja := public.casa_de(cliente);
  IF vieja = c.casa_id THEN RETURN jsonb_build_object('error', 'propia'); END IF;
  IF (SELECT count(*) FROM public.casa_miembros WHERE casa_id = vieja) > 1 THEN RETURN jsonb_build_object('error', 'ya_compartes'); END IF;
  IF (SELECT count(*) FROM public.casa_miembros WHERE casa_id = c.casa_id) >= 6 THEN RETURN jsonb_build_object('error', 'llena'); END IF;
  r := jsonb_build_object('nombre', public.nombre_de_pila(c.creado_por),
    'plantas', (SELECT count(*) FROM public.plantas_cliente WHERE casa_id = c.casa_id AND baja_el IS NULL), 'mias', (SELECT count(*) FROM public.plantas_cliente WHERE casa_id = vieja AND baja_el IS NULL));
  IF NOT aceptar THEN RETURN r; END IF;

  DELETE FROM public.casa_codigos WHERE huella = c.huella;
  UPDATE public.casa_miembros SET casa_id = c.casa_id, dueno = false, desde = now() WHERE customer_id = cliente;
  FOR z IN SELECT * FROM public.zonas_cliente WHERE casa_id = vieja ORDER BY created_at LOOP
    SELECT id INTO igual FROM public.zonas_cliente q WHERE q.casa_id = c.casa_id AND lower(btrim(q.nombre)) = lower(btrim(z.nombre)) AND (q.fuera, q.luz, q.llueve) = (z.fuera, z.luz, z.llueve) LIMIT 1;
    IF igual IS NOT NULL THEN -- el mismo sitio en las dos listas: se queda uno
      UPDATE public.plantas_cliente SET casa_id = c.casa_id, zona_id = igual WHERE zona_id = z.id;
      DELETE FROM public.zonas_cliente WHERE id = z.id;
    ELSE
      libre := z.nombre; n := 2;
      WHILE EXISTS (SELECT 1 FROM public.zonas_cliente q WHERE q.casa_id = c.casa_id AND lower(btrim(q.nombre)) = lower(btrim(libre))) LOOP libre := left(btrim(z.nombre), 36) || ' ' || n; n := n + 1; END LOOP;
      UPDATE public.zonas_cliente SET casa_id = c.casa_id, nombre = libre WHERE id = z.id;
    END IF;
  END LOOP;
  UPDATE public.plantas_cliente SET casa_id = c.casa_id WHERE casa_id = vieja;
  UPDATE public.casas SET codigo_postal = (SELECT codigo_postal FROM public.customers WHERE id = cliente) WHERE id = c.casa_id AND codigo_postal IS NULL;
  DELETE FROM public.casas WHERE id = vieja;
  DELETE FROM public.casa_intentos WHERE customer_id = cliente;
  RETURN r || jsonb_build_object('dentro', true);
END $$;

-- Saca a una persona a una casa nueva con las plantas que añadió ella. Lo demás se queda. La usan «salir» y «sacar».
CREATE FUNCTION public.separar_de_casa(cliente uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE vieja uuid; nueva uuid; era_dueno boolean; queda uuid; z public.zonas_cliente; copia uuid;
BEGIN
  SELECT casa_id, dueno INTO vieja, era_dueno FROM public.casa_miembros WHERE customer_id = cliente;
  INSERT INTO public.casas (codigo_postal) SELECT coalesce(u.codigo_postal, k.codigo_postal) FROM public.customers u, public.casas k WHERE u.id = cliente AND k.id = vieja RETURNING id INTO nueva;
  UPDATE public.casa_miembros SET casa_id = nueva, dueno = true, desde = now() WHERE customer_id = cliente;
  SELECT customer_id INTO queda FROM public.casa_miembros WHERE casa_id = vieja ORDER BY dueno DESC, desde LIMIT 1;
  IF era_dueno THEN UPDATE public.casa_miembros SET dueno = true WHERE customer_id = queda; END IF;
  DELETE FROM public.casa_codigos WHERE casa_id = vieja AND creado_por = cliente;

  FOR z IN SELECT * FROM public.zonas_cliente q WHERE q.casa_id = vieja
      AND (q.customer_id = cliente OR EXISTS (SELECT 1 FROM public.plantas_cliente p WHERE p.zona_id = q.id AND p.customer_id = cliente)) LOOP
    IF z.customer_id = cliente AND NOT EXISTS (SELECT 1 FROM public.plantas_cliente p WHERE p.zona_id = z.id AND p.customer_id <> cliente) THEN
      UPDATE public.zonas_cliente SET casa_id = nueva WHERE id = z.id; -- era suyo y no lo usa nadie más: va con sus plantas
    ELSE -- lo comparten: cada casa se queda con uno
      IF EXISTS (SELECT 1 FROM public.plantas_cliente p WHERE p.zona_id = z.id AND p.customer_id = cliente) THEN
        INSERT INTO public.zonas_cliente (customer_id, nombre, fuera, luz, llueve) VALUES (cliente, z.nombre, z.fuera, z.luz, z.llueve) RETURNING id INTO copia;
        UPDATE public.plantas_cliente SET casa_id = nueva, zona_id = copia WHERE zona_id = z.id AND customer_id = cliente;
      END IF;
      IF z.customer_id = cliente THEN UPDATE public.zonas_cliente SET customer_id = queda WHERE id = z.id; END IF;
    END IF;
  END LOOP;
  UPDATE public.plantas_cliente SET casa_id = nueva WHERE casa_id = vieja AND customer_id = cliente;
END $$;
CREATE FUNCTION public.salir_de_casa() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := public.yo();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('casas'));
  IF (SELECT count(*) FROM public.casa_miembros WHERE casa_id = (SELECT casa_id FROM public.casa_miembros WHERE customer_id = cliente)) < 2 THEN RETURN jsonb_build_object('error', 'solo'); END IF;
  PERFORM public.separar_de_casa(cliente);
  RETURN jsonb_build_object('fuera', true);
END $$;
CREATE FUNCTION public.sacar_de_casa(persona uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cliente uuid := public.yo();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('casas'));
  IF persona = cliente OR NOT EXISTS (SELECT 1 FROM public.casa_miembros a JOIN public.casa_miembros b ON b.casa_id = a.casa_id WHERE a.customer_id = cliente AND a.dueno AND b.customer_id = persona) THEN
    RETURN jsonb_build_object('error', 'dueno');
  END IF;
  PERFORM public.separar_de_casa(persona);
  RETURN jsonb_build_object('fuera', true);
END $$;

-- «Es la misma planta»: se queda la que tenga más historia, con la historia de las dos. La otra pasa a baja, no se borra.
CREATE FUNCTION public.juntar_plantas(una uuid, otra uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.plantas_cliente; b public.plantas_cliente; casa uuid := public.mi_casa();
BEGIN
  PERFORM 1 FROM public.plantas_cliente WHERE id IN (una, otra) ORDER BY id FOR UPDATE;
  SELECT p.* INTO a FROM public.plantas_cliente p WHERE p.id IN (una, otra) AND p.casa_id = casa AND p.baja_el IS NULL
    ORDER BY (SELECT count(*) FROM public.cuidados_hechos h WHERE h.planta_id = p.id) DESC, p.con_foto DESC, p.created_at LIMIT 1;
  SELECT p.* INTO b FROM public.plantas_cliente p WHERE p.id IN (una, otra) AND p.casa_id = casa AND p.baja_el IS NULL AND p.id <> a.id;
  IF b.id IS NULL THEN RETURN jsonb_build_object('error', 'planta'); END IF;
  UPDATE public.cuidados_hechos SET planta_id = a.id WHERE planta_id = b.id;
  UPDATE public.plantas_cliente SET zona_id = coalesce(a.zona_id, b.zona_id), ultimo_riego = greatest(a.ultimo_riego, b.ultimo_riego), ultimo_abono = greatest(a.ultimo_abono, b.ultimo_abono),
    ultima_maceta = greatest(a.ultima_maceta, b.ultima_maceta), ultima_mirada = greatest(a.ultima_mirada, b.ultima_mirada), desde = least(a.desde, b.desde) WHERE id = a.id;
  UPDATE public.plantas_cliente SET baja_el = (now() AT TIME ZONE 'Europe/Madrid')::date, baja_por = 'repetida' WHERE id = b.id;
  RETURN jsonb_build_object('queda', a.id);
END $$;

-- Si alguien borra su cuenta y no vive solo, sus plantas se quedan en la casa sin su nombre y sin sus fotos.
CREATE FUNCTION public.al_borrar_cliente() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE casa uuid; queda uuid;
BEGIN
  SELECT casa_id INTO casa FROM public.casa_miembros WHERE customer_id = OLD.id;
  IF casa IS NULL THEN RETURN OLD; END IF;
  SELECT customer_id INTO queda FROM public.casa_miembros WHERE casa_id = casa AND customer_id <> OLD.id ORDER BY dueno DESC, desde LIMIT 1;
  IF queda IS NULL THEN DELETE FROM public.casas WHERE id = casa; RETURN OLD; END IF;
  UPDATE public.casa_miembros SET dueno = true WHERE customer_id = queda AND NOT EXISTS (SELECT 1 FROM public.casa_miembros WHERE casa_id = casa AND dueno AND customer_id <> OLD.id);
  UPDATE public.zonas_cliente   SET customer_id = queda WHERE customer_id = OLD.id;
  UPDATE public.plantas_cliente SET customer_id = queda, compra = NULL, con_foto = false WHERE customer_id = OLD.id;
  RETURN OLD;
END $$;
CREATE TRIGGER trg_al_borrar_cliente BEFORE DELETE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.al_borrar_cliente();

-- ─── Quién puede llamar a cada función ───
REVOKE ALL ON FUNCTION public.casa_de(uuid), public.casa_al_alta(), public.yo(), public.mi_casa(), public.poner_casa(), public.subir_version(), public.cp_a_la_casa(), public.nombre_de_pila(uuid), public.huella_codigo(text), public.ver_casa(),
  public.invitar_a_casa(), public.anular_invitaciones(), public.entrar_en_casa(text, boolean), public.separar_de_casa(uuid), public.salir_de_casa(), public.sacar_de_casa(uuid), public.juntar_plantas(uuid, uuid), public.al_borrar_cliente() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.yo(), public.mi_casa(), public.ver_casa(), public.invitar_a_casa(), public.anular_invitaciones(), public.entrar_en_casa(text, boolean), public.salir_de_casa(), public.sacar_de_casa(uuid), public.juntar_plantas(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.casa_de(uuid), public.nombre_de_pila(uuid) TO service_role;
