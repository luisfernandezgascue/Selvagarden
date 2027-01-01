-- Servicio de jardinería: jardines de cada cliente, agenda y citas, con sus estados, su parte de trabajo y su firma.
-- Aplicar antes de publicar el código. A lo que hay solo le añade una columna en «customers» (es_jardinero). Nace cerrado: solo lo ve el equipo.
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- Una sola fila. Minutos del día para las horas (510 son las 8:30) y 1 a 7 para los días (1, lunes). Precios con IVA, PROVISIONALES hasta el escandallo.
CREATE TABLE public.jardineria_ajustes (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  abierto boolean NOT NULL DEFAULT false,
  abre smallint NOT NULL DEFAULT 510, cierra smallint NOT NULL DEFAULT 1050, comida_ini smallint NOT NULL DEFAULT 840, comida_fin smallint NOT NULL DEFAULT 900,
  dias smallint[] NOT NULL DEFAULT '{1,2,3,4,5}', dias_lejos smallint[] NOT NULL DEFAULT '{4}',
  antelacion_h smallint NOT NULL DEFAULT 48 CHECK (antelacion_h BETWEEN 0 AND 720), dias_vista smallint NOT NULL DEFAULT 42 CHECK (dias_vista BETWEEN 1 AND 180),
  hora numeric(6,2) NOT NULL DEFAULT 43, salida_cerca numeric(6,2) NOT NULL DEFAULT 30, salida_lejos numeric(6,2) NOT NULL DEFAULT 65,
  visita_cerca numeric(6,2) NOT NULL DEFAULT 49, visita_lejos numeric(6,2) NOT NULL DEFAULT 69,
  factor numeric(4,2) NOT NULL DEFAULT 1 CHECK (factor BETWEEN 0.5 AND 2),
  CHECK (abre < comida_ini AND comida_ini < comida_fin AND comida_fin < cierra)
);
INSERT INTO public.jardineria_ajustes DEFAULT VALUES;

-- Un horario vacío es «el general». Su cuenta se enlaza sola por el correo: ya la tenga o la cree después.
CREATE TABLE public.jardineros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 60),
  email text CHECK (email = lower(btrim(email)) AND email LIKE '%_@_%._%'),
  customer_id uuid UNIQUE REFERENCES public.customers(id) ON DELETE SET NULL,
  activo boolean NOT NULL DEFAULT true,
  dias smallint[], abre smallint, cierra smallint,
  CHECK (dias <@ '{1,2,3,4,5,6,7}'::smallint[]), CHECK ((abre IS NULL) = (cierra IS NULL) AND (abre IS NULL OR (abre >= 0 AND abre < cierra AND cierra <= 1440)))
);
CREATE UNIQUE INDEX jardineros_email_key ON public.jardineros (email);
INSERT INTO public.jardineros (nombre) VALUES ('Jardinero 1');

CREATE TABLE public.jardineros_ausencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jardinero_id uuid NOT NULL REFERENCES public.jardineros(id) ON DELETE CASCADE,
  desde date NOT NULL, hasta date NOT NULL CHECK (hasta >= desde), motivo text CHECK (length(motivo) <= 80)
);
CREATE INDEX jardineros_ausencias_idx ON public.jardineros_ausencias (jardinero_id, hasta);

-- La marca de empleado de cada cuenta. La app la lee al entrar; el cliente no puede escribirla (solo tiene permiso sobre su nombre, teléfono y código postal).
ALTER TABLE public.customers ADD COLUMN es_jardinero boolean NOT NULL DEFAULT false;
CREATE FUNCTION public.enlazar_jardinero() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.customer_id := (SELECT c.id FROM public.customers c WHERE lower(c.email) = NEW.email ORDER BY c.created_at LIMIT 1); RETURN NEW;
END $$;
CREATE TRIGGER trg_enlazar_jardinero BEFORE INSERT OR UPDATE OF email ON public.jardineros FOR EACH ROW EXECUTE FUNCTION public.enlazar_jardinero();
CREATE FUNCTION public.marcar_jardineros() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.customers c SET es_jardinero = NOT c.es_jardinero WHERE c.es_jardinero IS DISTINCT FROM EXISTS (SELECT 1 FROM public.jardineros j WHERE j.customer_id = c.id AND j.activo); RETURN NULL;
END $$;
CREATE TRIGGER trg_marcar_jardineros AFTER INSERT OR UPDATE OR DELETE ON public.jardineros FOR EACH STATEMENT EXECUTE FUNCTION public.marcar_jardineros();
-- Quien crea la cuenta después de que lo den de alta. El correo de la cuenta es el de su sesión, ya confirmado: lo exige la regla «customers_alta».
CREATE FUNCTION public.jardinero_al_alta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.jardineros SET customer_id = NEW.id WHERE email = lower(NEW.email) AND customer_id IS NULL; RETURN NULL;
END $$;
CREATE TRIGGER trg_jardinero_al_alta AFTER INSERT ON public.customers FOR EACH ROW EXECUTE FUNCTION public.jardinero_al_alta();

CREATE TABLE public.jardineria_cerrados (dia date PRIMARY KEY, motivo text CHECK (length(motivo) <= 80));
-- Festivos de 2027 entre semana. COMPROBAR con el calendario oficial de Navarra y añadir el local.
INSERT INTO public.jardineria_cerrados (dia, motivo) VALUES ('2027-01-06', 'Reyes'), ('2027-03-25', 'Jueves Santo'), ('2027-03-26', 'Viernes Santo'), ('2027-03-29', 'Lunes de Pascua'),
  ('2027-10-12', 'Fiesta Nacional'), ('2027-11-01', 'Todos los Santos'), ('2027-12-03', 'San Francisco Javier'), ('2027-12-06', 'Constitución'), ('2027-12-08', 'Inmaculada');

CREATE TABLE public.jardines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  cp text NOT NULL CHECK (cp ~ '^[0-9]{5}$'), pueblo text NOT NULL CHECK (length(pueblo) <= 80),
  direccion text NOT NULL CHECK (length(btrim(direccion)) BETWEEN 4 AND 160), indicaciones text CHECK (length(indicaciones) <= 300), telefono text NOT NULL CHECK (telefono ~ '^[+0-9 ]{9,18}$'),
  nota_equipo text CHECK (length(nota_equipo) <= 500), -- lo que el equipo quiere recordar de ese sitio. El cliente no la ve en la app
  m2 integer NOT NULL CHECK (m2 BETWEEN 1 AND 20000), cesped text NOT NULL, seto integer NOT NULL DEFAULT 0 CHECK (seto BETWEEN 0 AND 1000), altura text NOT NULL, estado text NOT NULL,
  actualizado_el timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, cp, pueblo, direccion)
);

CREATE TABLE public.servicios_jardin (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  jardin_id uuid REFERENCES public.jardines(id) ON DELETE SET NULL,
  jardinero_id uuid NOT NULL REFERENCES public.jardineros(id),
  tipo text NOT NULL CHECK (tipo IN ('visita', 'servicio')),
  estado text NOT NULL DEFAULT 'solicitado' CHECK (estado IN ('solicitado', 'aceptado', 'de_camino', 'en_casa', 'en_marcha', 'terminado', 'firmado', 'rechazado', 'cancelado')),
  inicio timestamptz NOT NULL, fin timestamptz NOT NULL, viaje smallint NOT NULL CHECK (viaje BETWEEN 0 AND 120),
  desde timestamptz NOT NULL, hasta timestamptz NOT NULL, -- lo que ocupa en la agenda: con el viaje de ida y el de vuelta
  zona text NOT NULL CHECK (zona IN ('cerca', 'lejos')),
  jardin jsonb NOT NULL, -- cómo era el jardín y dónde, el día que se pidió
  minutos smallint NOT NULL, calculado smallint, precio numeric(8,2) NOT NULL CHECK (precio >= 0), nota text CHECK (length(nota) <= 500),
  condiciones text NOT NULL, inicio_expreso boolean NOT NULL DEFAULT false, pedido_el timestamptz NOT NULL DEFAULT now(),
  aceptado_el timestamptz, camino_el timestamptz, llegado_el timestamptz, empezado_el timestamptz, terminado_el timestamptz, firmado_el timestamptz, cerrado_el timestamptz, motivo text CHECK (length(motivo) <= 300),
  cambio jsonb, -- si el jardín no era como en la solicitud: qué, notas, precio y tiempo nuevos, y lo que decidió el cliente
  -- La reserva es el desplazamiento y el tiempo de quien va: va dentro del precio. «retenido» es lo que se cobra de ella si la cita se cancela (0, nada).
  reserva numeric(8,2) NOT NULL DEFAULT 0 CHECK (reserva >= 0 AND reserva <= precio), reserva_estado text NOT NULL DEFAULT 'pendiente' CHECK (reserva_estado IN ('pendiente', 'pagada', 'devuelta')),
  retenido numeric(8,2) CHECK (retenido >= 0 AND retenido <= reserva), causa text CHECK (causa IN ('ausente', 'cliente', 'tiempo', 'nosotros', 'tarde')), reclamacion jsonb,
  visita_id uuid REFERENCES public.servicios_jardin(id) ON DELETE SET NULL, descuento numeric(8,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0), -- la visita que se descuenta de este trabajo
  precio_pedido numeric(8,2), sin_fotos text CHECK (length(sin_fotos) <= 200),
  hecho text[] NOT NULL DEFAULT '{}', resumen text CHECK (length(resumen) <= 1000), importe numeric(8,2) CHECK (importe >= 0 AND importe <= precio),
  documento jsonb, huella text, firma text CHECK (length(firma) <= 200000), email_el timestamptz,
  CHECK (fin > inicio AND desde <= inicio AND hasta >= fin), CHECK (estado <> 'firmado' OR (firma IS NOT NULL AND documento IS NOT NULL AND huella IS NOT NULL)),
  -- Dos citas del mismo jardinero no se pisan, contando el viaje de ida y el de vuelta. Lo impide la base de datos aunque dos clientes reserven a la vez.
  CONSTRAINT sin_pisarse EXCLUDE USING gist (jardinero_id WITH =, tstzrange(desde, hasta) WITH &&) WHERE (estado NOT IN ('rechazado', 'cancelado'))
);
CREATE INDEX servicios_jardin_cliente_idx ON public.servicios_jardin (customer_id, inicio DESC);
CREATE INDEX servicios_jardin_jardin_idx ON public.servicios_jardin (jardin_id);
-- Cada visita se descuenta una sola vez.
CREATE UNIQUE INDEX servicios_jardin_visita_key ON public.servicios_jardin (visita_id) WHERE estado NOT IN ('rechazado', 'cancelado');
CREATE INDEX servicios_jardin_inicio_idx ON public.servicios_jardin (inicio);

-- Fotos del servicio. El archivo está en la carpeta privada «servicios»: cliente/servicio/foto.jpg.
CREATE TABLE public.servicio_fotos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  servicio_id uuid NOT NULL REFERENCES public.servicios_jardin(id) ON DELETE CASCADE,
  fase text NOT NULL CHECK (fase IN ('antes', 'distinto', 'despues')),
  ruta text NOT NULL UNIQUE, lista boolean NOT NULL DEFAULT false, -- lista: el archivo ha llegado
  subida_por uuid REFERENCES public.customers(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX servicio_fotos_servicio_idx ON public.servicio_fotos (servicio_id, created_at);
CREATE INDEX servicio_fotos_subida_por_idx ON public.servicio_fotos (subida_por);
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('servicios', 'servicios', false, 2097152, '{image/jpeg}') ON CONFLICT (id) DO NOTHING;

-- Las fotos de un parte firmado tampoco se tocan.
CREATE FUNCTION public.fotos_firmadas_no_cambian() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.servicios_jardin WHERE id = coalesce(NEW.servicio_id, OLD.servicio_id) AND estado = 'firmado') AND (TG_OP <> 'UPDATE' OR NEW.ruta <> OLD.ruta OR NEW.fase <> OLD.fase) THEN RAISE EXCEPTION 'Las fotos de un parte firmado no se pueden cambiar'; END IF;
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER trg_fotos_firmadas BEFORE INSERT OR UPDATE OR DELETE ON public.servicio_fotos FOR EACH ROW EXECUTE FUNCTION public.fotos_firmadas_no_cambian();

-- Lo firmado no se toca: ni el parte, ni la firma, ni el precio. Solo se apunta cuándo salió el correo, si la reserva está pagada y si el cliente reclama.
CREATE FUNCTION public.parte_firmado_no_cambia() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.estado = 'firmado' AND (to_jsonb(NEW) - '{email_el,jardin_id,visita_id,reserva_estado,reclamacion}'::text[]) IS DISTINCT FROM (to_jsonb(OLD) - '{email_el,jardin_id,visita_id,reserva_estado,reclamacion}'::text[]) THEN RAISE EXCEPTION 'Un parte firmado no se puede cambiar'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_parte_firmado BEFORE UPDATE ON public.servicios_jardin FOR EACH ROW EXECUTE FUNCTION public.parte_firmado_no_cambia();

-- Direcciones, teléfonos y firmas: solo entra el servidor (api/servicios.js), que da a cada uno lo suyo.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['jardineria_ajustes', 'jardineros', 'jardineros_ausencias', 'jardineria_cerrados', 'jardines', 'servicios_jardin', 'servicio_fotos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.parte_firmado_no_cambia(), public.fotos_firmadas_no_cambian(), public.enlazar_jardinero(), public.marcar_jardineros(), public.jardinero_al_alta() FROM PUBLIC, anon, authenticated;
