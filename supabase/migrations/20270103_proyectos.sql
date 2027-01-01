-- Proyectos de jardinería: una ficha por trabajo con sus citas, fotos, presupuestos, facturas, horas y material. Base de la rentabilidad.
-- Va después de 20270102_jardineria.sql y antes de publicar el código. No borra nada. Las facturas se emiten fuera de la app: aquí solo se guarda su PDF y su importe.
ALTER TABLE public.jardineros ADD COLUMN coste_hora numeric(6,2) CHECK (coste_hora > 0 AND coste_hora < 500); -- lo que nos cuesta, sin IVA. Solo lo ve un administrador

CREATE TABLE public.proyectos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  jardin_id uuid REFERENCES public.jardines(id) ON DELETE SET NULL,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  estado text NOT NULL DEFAULT 'valorando' CHECK (estado IN ('valorando', 'presupuestado', 'aceptado', 'en_curso', 'terminado', 'perdido')),
  sitio jsonb NOT NULL, -- dirección y cómo era el jardín al abrirlo
  ficha jsonb NOT NULL DEFAULT '{}', -- lo que se mide y se ve en la visita
  erp_numero text UNIQUE CHECK (length(btrim(erp_numero)) BETWEEN 1 AND 20), -- su número en el programa de gestión, cuando exista allí
  creado_el timestamptz NOT NULL DEFAULT now(), cerrado_el timestamptz
);
CREATE INDEX proyectos_cliente_idx ON public.proyectos (customer_id, creado_el DESC);
CREATE INDEX proyectos_jardin_idx ON public.proyectos (jardin_id);

CREATE TABLE public.presupuestos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  proyecto_id uuid NOT NULL REFERENCES public.proyectos(id) ON DELETE CASCADE,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'enviado', 'aceptado', 'rechazado', 'anulado')),
  lineas jsonb NOT NULL DEFAULT '[]', nota text CHECK (length(nota) <= 1000),
  base numeric(10,2) NOT NULL DEFAULT 0, iva numeric(10,2) NOT NULL DEFAULT 0, total numeric(10,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  visita_id uuid REFERENCES public.servicios_jardin(id) ON DELETE SET NULL, descuento numeric(8,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0 AND descuento <= total),
  dias smallint NOT NULL DEFAULT 30 CHECK (dias BETWEEN 1 AND 180), vence date,
  documento jsonb, huella text, creado_el timestamptz NOT NULL DEFAULT now(), enviado_el timestamptz, decidido_el timestamptz, decidido_por text CHECK (length(decidido_por) <= 80), motivo text CHECK (length(motivo) <= 500),
  CHECK (estado = 'borrador' OR (documento IS NOT NULL AND huella IS NOT NULL AND vence IS NOT NULL))
);
CREATE INDEX presupuestos_proyecto_idx ON public.presupuestos (proyecto_id, creado_el DESC);
CREATE UNIQUE INDEX presupuestos_un_enviado ON public.presupuestos (proyecto_id) WHERE estado = 'enviado'; -- el cliente nunca ve dos a la vez
CREATE UNIQUE INDEX presupuestos_visita_key ON public.presupuestos (visita_id) WHERE estado = 'aceptado';

-- Lo que el cliente ha recibido no cambia: para corregirlo se manda otro.
CREATE FUNCTION public.presupuesto_enviado_no_cambia() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.estado <> 'borrador' AND (NEW.estado = 'borrador' OR (to_jsonb(NEW) - '{estado,decidido_el,decidido_por,motivo,visita_id}'::text[]) IS DISTINCT FROM (to_jsonb(OLD) - '{estado,decidido_el,decidido_por,motivo,visita_id}'::text[])) THEN RAISE EXCEPTION 'Un presupuesto enviado no se puede cambiar'; END IF;
  IF OLD.estado IN ('aceptado', 'rechazado', 'anulado') AND NEW.estado <> OLD.estado THEN RAISE EXCEPTION 'Este presupuesto ya está cerrado'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_presupuesto_enviado BEFORE UPDATE ON public.presupuestos FOR EACH ROW EXECUTE FUNCTION public.presupuesto_enviado_no_cambia();

CREATE TABLE public.proyecto_facturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proyecto_id uuid NOT NULL REFERENCES public.proyectos(id) ON DELETE CASCADE,
  numero text NOT NULL UNIQUE CHECK (length(btrim(numero)) BETWEEN 1 AND 30), fecha date NOT NULL,
  base numeric(10,2) NOT NULL, total numeric(10,2) NOT NULL, ruta text NOT NULL UNIQUE,
  pagada_el date, enviada_el timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX proyecto_facturas_proyecto_idx ON public.proyecto_facturas (proyecto_id, fecha DESC);

CREATE TABLE public.proyecto_costes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proyecto_id uuid NOT NULL REFERENCES public.proyectos(id) ON DELETE CASCADE,
  servicio_id uuid REFERENCES public.servicios_jardin(id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('horas', 'material', 'otro')), texto text NOT NULL CHECK (length(btrim(texto)) BETWEEN 1 AND 160),
  cantidad numeric(9,2) NOT NULL CHECK (cantidad > 0), coste numeric(9,2) CHECK (coste >= 0), -- por unidad, sin IVA. Vacío: falta ponerlo
  automatico boolean NOT NULL DEFAULT false, dia date NOT NULL, apuntado_por uuid REFERENCES public.customers(id) ON DELETE SET NULL, creado_el timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX proyecto_costes_proyecto_idx ON public.proyecto_costes (proyecto_id, dia);
CREATE UNIQUE INDEX proyecto_costes_horas_key ON public.proyecto_costes (servicio_id) WHERE automatico; -- las horas de una cita se apuntan una vez
CREATE INDEX proyecto_costes_apuntado_idx ON public.proyecto_costes (apuntado_por);

ALTER TABLE public.servicios_jardin ADD COLUMN proyecto_id uuid REFERENCES public.proyectos(id) ON DELETE SET NULL, ADD COLUMN presupuesto_id uuid REFERENCES public.presupuestos(id) ON DELETE SET NULL;
CREATE INDEX servicios_jardin_proyecto_idx ON public.servicios_jardin (proyecto_id);
CREATE INDEX servicios_jardin_presupuesto_idx ON public.servicios_jardin (presupuesto_id);
-- Un parte firmado sigue sin cambiar; solo se le puede enlazar su proyecto.
CREATE OR REPLACE FUNCTION public.parte_firmado_no_cambia() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.estado = 'firmado' AND (to_jsonb(NEW) - '{email_el,jardin_id,visita_id,reserva_estado,reclamacion,proyecto_id,presupuesto_id}'::text[]) IS DISTINCT FROM (to_jsonb(OLD) - '{email_el,jardin_id,visita_id,reserva_estado,reclamacion,proyecto_id,presupuesto_id}'::text[]) THEN RAISE EXCEPTION 'Un parte firmado no se puede cambiar'; END IF;
  RETURN NEW;
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('proyectos', 'proyectos', false, 5242880, '{application/pdf}') ON CONFLICT (id) DO NOTHING;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['proyectos', 'presupuestos', 'proyecto_facturas', 'proyecto_costes'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.presupuesto_enviado_no_cambia(), public.parte_firmado_no_cambia() FROM PUBLIC, anon, authenticated;
