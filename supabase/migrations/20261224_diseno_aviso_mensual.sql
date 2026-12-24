-- Aviso por email cuando el gasto de IA de un mes pasa de una cantidad. No corta nada: para eso está el tope anual.
ALTER TABLE public.diseno_ajustes ADD COLUMN aviso_mensual numeric NOT NULL DEFAULT 80 CHECK (aviso_mensual >= 0);
GRANT UPDATE (aviso_mensual) ON public.diseno_ajustes TO authenticated;
