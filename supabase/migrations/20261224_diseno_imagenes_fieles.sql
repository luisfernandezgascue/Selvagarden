-- Imágenes que respetan la lista: el color de cada maceta para la maqueta y qué grupos del plano se ven en cada foto.
ALTER TABLE public.producto_etiquetas ADD COLUMN tono text CHECK (tono ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE public.diseno_imagenes    ADD COLUMN se_ven jsonb; -- { "1": 2, "3": 1 }: grupo del plano y cuántos

-- Cómo es cada maceta según la foto que ve el cliente en la tienda, no según su código de color.
UPDATE public.producto_etiquetas e SET visual = v.visual, tono = v.tono
FROM public.products p, (VALUES
  ('4-LU-4001', 'small rounded taupe-brown pot with fine horizontal ribs', '#8E7263'),
  ('4-LU-4002', 'round tapered pot in light terracotta with a thick rim', '#CFA98A'),
  ('4-LU-4003', 'cream-white cylindrical pot with fine vertical fluting, softly rounded at the base', '#EFE9DC'),
  ('4-LU-4004', 'off-white, smooth, rounded bowl-shaped pot with a small mouth', '#F1EEE8'),
  ('4-PL-4005-BL-P17', 'olive green round pot with vertical ribs', '#7D8A3C'),
  ('4-PL-4005-BL-P27', 'tall tapered sage grey-green pot with fine wavy vertical ribs', '#A9B3A0'),
  ('4-BA-4010-TE-P12', 'rounded cylindrical pot in pale textured terracotta', '#CBA48A'),
  ('4-BA-4010-TE-P17', 'light terracotta barrel-shaped pot with faint whitish bands', '#D3A67E')
) AS v(sku, visual, tono)
WHERE p.id = e.product_id AND p.sku LIKE v.sku || '%' AND NOT e.provisional;
