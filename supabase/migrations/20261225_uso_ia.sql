-- Consultas a la IA por cliente y día: para poner un límite y saber cuánto se usa.
-- No guarda la foto ni la respuesta. Aplicar ANTES de publicar el código que la usa.
CREATE TABLE public.uso_ia (
  dia     date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Madrid')::date,
  auth_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  funcion text NOT NULL CHECK (funcion IN ('diagnostico','ramo')),
  veces   integer NOT NULL DEFAULT 1 CHECK (veces >= 0),
  PRIMARY KEY (dia, auth_id, funcion)
);
ALTER TABLE public.uso_ia ENABLE ROW LEVEL SECURITY; -- sin reglas: solo la usa el servidor
REVOKE ALL ON public.uso_ia FROM anon, authenticated;
GRANT ALL ON public.uso_ia TO service_role;

-- Cuenta una consulta si cabe. Devuelve 'ok', 'cliente' (ha llegado a su límite) o 'tienda' (límite de todos).
-- maximo y maximo_total a NULL: sin límite, para el equipo.
CREATE FUNCTION public.anotar_uso_ia(quien uuid, que text, maximo integer, maximo_total integer) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE hoy date := (now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('uso_ia')); -- de una en una, para que dos a la vez no se salten el límite
  IF maximo IS NOT NULL AND coalesce((SELECT u.veces FROM public.uso_ia u WHERE u.dia = hoy AND u.auth_id = quien AND u.funcion = que), 0) >= maximo THEN RETURN 'cliente'; END IF;
  IF maximo_total IS NOT NULL AND coalesce((SELECT sum(u.veces) FROM public.uso_ia u WHERE u.dia = hoy), 0) >= maximo_total THEN RETURN 'tienda'; END IF;
  INSERT INTO public.uso_ia AS u (dia, auth_id, funcion) VALUES (hoy, quien, que)
    ON CONFLICT (dia, auth_id, funcion) DO UPDATE SET veces = u.veces + 1;
  RETURN 'ok';
END $$;

CREATE FUNCTION public.devolver_uso_ia(quien uuid, que text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.uso_ia SET veces = greatest(veces - 1, 0)
  WHERE dia = (now() AT TIME ZONE 'Europe/Madrid')::date AND auth_id = quien AND funcion = que;
$$;

REVOKE ALL ON FUNCTION public.anotar_uso_ia(uuid, text, integer, integer), public.devolver_uso_ia(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anotar_uso_ia(uuid, text, integer, integer), public.devolver_uso_ia(uuid, text) TO service_role;
