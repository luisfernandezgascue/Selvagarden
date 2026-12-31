-- Club: 5, 7 y 10 % (antes 3, 5 y 8 %) y Babilonia desde 1.000 € (antes 1.500 €), siempre en 12 meses. Va detrás de 20261231_consumo_12_meses.sql.
-- En la app están en src/lib/niveles.js y han de coincidir.
CREATE OR REPLACE FUNCTION public.descuento_de_nivel(nivel text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE nivel WHEN 'babilonia' THEN 10 WHEN 'versailles' THEN 7 WHEN 'alhambra' THEN 5 ELSE 0 END;
$$;

CREATE OR REPLACE FUNCTION public.nivel_por_consumo(consumo numeric) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN consumo >= 1000 THEN 'babilonia' WHEN consumo >= 600 THEN 'versailles' WHEN consumo >= 200 THEN 'alhambra' ELSE 'sin_nivel' END;
$$;

-- Quien ya tiene ficha pasa a su nivel y a su porcentaje nuevos. No cambia su consumo ni sus puntos.
UPDATE public.customers SET consumo_anual = consumo_anual WHERE nivel_lealtad IS DISTINCT FROM public.nivel_por_consumo(consumo_anual);
UPDATE public.customers SET descuento_activo = public.descuento_de_nivel(nivel_lealtad) WHERE descuento_activo IS DISTINCT FROM public.descuento_de_nivel(nivel_lealtad);
