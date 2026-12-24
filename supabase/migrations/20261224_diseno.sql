-- «Diseña tu espacio»: etiquetas del catálogo, conocimiento de plantas y diseños guardados.
-- Las etiquetas van en tabla propia a propósito: cambiar «products» avisa a Shopify en cada fila.

-- 1. Qué sabe la tienda de cada planta, tengamos o no producto.
CREATE TABLE public.especies (
  slug      text PRIMARY KEY,
  nombre    text NOT NULL,
  botanico  text NOT NULL,
  luz       text[] NOT NULL CHECK (luz <@ ARRAY['sol','media','sombra']),              -- sol: +6 h; media: 3-6 h o sol de mañana
  frio      text NOT NULL CHECK (frio IN ('resiste','protege','no_hiela','temporada','interior')),
  agua      text NOT NULL CHECK (agua IN ('poca','media','mucha')),
  seguridad text NOT NULL DEFAULT 'sin_confirmar' CHECK (seguridad IN ('segura','toxica','pinchos','sin_confirmar')), -- niños y mascotas
  funciones text[] NOT NULL CHECK (funciones <@ ARRAY['aromatica','huerto','flor','verde','trepadora','seto','arbol','tapizante']),
  tamano    smallint NOT NULL CHECK (tamano BETWEEN 1 AND 3),                          -- 1 pequeña, 2 mediana, 3 grande
  nota      text,
  revisado  boolean NOT NULL DEFAULT false                                             -- true cuando lo valide el equipo
);

-- 2. Etiquetas de cada producto: qué es, dónde va, medida y estilo.
CREATE TABLE public.producto_etiquetas (
  product_id  uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  tipo        text NOT NULL CHECK (tipo IN ('planta','maceta','jardinera','sustrato','abono','riego','herramienta','cesped_natural','cesped_artificial','tarima','grava','celosia','mobiliario','iluminacion','decoracion')),
  especie     text REFERENCES public.especies(slug) ON UPDATE CASCADE,
  lugares     text[] NOT NULL DEFAULT '{}' CHECK (lugares <@ ARRAY['interior','balcon','terraza','patio','jardin']),
  estilo      text,             -- macetas: barro, ligera, diseno…
  diametro_cm numeric CHECK (diametro_cm > 0),
  litros      numeric CHECK (litros > 0),   -- sustratos y macetas
  m2          numeric CHECK (m2 > 0),       -- lo que cubre una unidad: césped, tarima, grava
  revisado    boolean NOT NULL DEFAULT false,
  CHECK (tipo <> 'planta' OR especie IS NOT NULL)
);
CREATE INDEX producto_etiquetas_tipo_idx    ON public.producto_etiquetas (tipo);
CREATE INDEX producto_etiquetas_especie_idx ON public.producto_etiquetas (especie);

-- 3. Diseños de cada cliente. Las fotos no se guardan.
CREATE TABLE public.disenos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  estado      text NOT NULL DEFAULT 'en_curso' CHECK (estado IN ('en_curso','lista','error')),
  respuestas  jsonb NOT NULL,
  resultado   jsonb,
  modelo      text
);
CREATE INDEX disenos_cliente_idx ON public.disenos (customer_id, created_at DESC);

ALTER TABLE public.especies           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.producto_etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disenos            ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.especies, public.producto_etiquetas, public.disenos FROM anon, authenticated;
GRANT ALL ON public.especies, public.producto_etiquetas, public.disenos TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.especies, public.producto_etiquetas TO authenticated;
GRANT SELECT ON public.disenos TO authenticated; -- sin borrar: el límite mensual se cuenta con estas filas
GRANT UPDATE (resultado) ON public.disenos TO authenticated;

CREATE POLICY especies_leer      ON public.especies           FOR SELECT TO authenticated USING (true);
CREATE POLICY especies_admin     ON public.especies           FOR ALL    TO authenticated USING ((SELECT public.es_administrador())) WITH CHECK ((SELECT public.es_administrador()));
CREATE POLICY etiquetas_leer     ON public.producto_etiquetas FOR SELECT TO authenticated USING (true);
CREATE POLICY etiquetas_admin    ON public.producto_etiquetas FOR ALL    TO authenticated USING ((SELECT public.es_administrador())) WITH CHECK ((SELECT public.es_administrador()));
CREATE POLICY disenos_ver        ON public.disenos FOR SELECT TO authenticated USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));
CREATE POLICY disenos_guardar    ON public.disenos FOR UPDATE TO authenticated
  USING (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())))
  WITH CHECK (customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())));

-- 4. Primera carga. Todo queda como «sin revisar» hasta que lo valide el equipo.
-- «segura» solo donde se ha contrastado para perros y gatos (lista de la ASPCA); en la duda, sin_confirmar.
INSERT INTO public.especies (slug, nombre, botanico, luz, frio, agua, seguridad, funciones, tamano, nota) VALUES
('romero','Romero','Salvia rosmarinus','{sol,media}','resiste','poca','segura','{aromatica,verde}',1,'Aguanta sequía, viento y heladas.'),
('tomillo','Tomillo','Thymus vulgaris','{sol,media}','resiste','poca','segura','{aromatica,tapizante}',1,'Cuelga por el borde de la maceta.'),
('salvia','Salvia','Salvia officinalis','{sol,media}','resiste','poca','segura','{aromatica,flor}',1,'Hoja gris y flor morada en primavera.'),
('albahaca','Albahaca','Ocimum basilicum','{sol,media}','temporada','media','segura','{aromatica,huerto}',1,'De mayo a octubre: muere con el frío.'),
('lavanda','Lavanda','Lavandula angustifolia','{sol,media}','resiste','poca','toxica','{aromatica,flor}',1,'Florece más cuanto más sol. Podar tras la flor.'),
('menta','Menta','Mentha spicata','{media,sombra}','resiste','mucha','toxica','{aromatica,huerto}',1,'Sola en su maceta: invade a las demás. Rebrota en primavera.'),
('oregano','Orégano','Origanum vulgare','{sol,media}','resiste','poca','toxica','{aromatica,huerto,tapizante}',1,NULL),
('perejil','Perejil','Petroselinum crispum','{media,sombra}','protege','media','toxica','{aromatica,huerto}',1,NULL),
('cebollino','Cebollino','Allium schoenoprasum','{sol,media}','resiste','media','toxica','{aromatica,huerto,flor}',1,NULL),
('fresa','Fresa','Fragaria × ananassa','{sol,media}','resiste','media','sin_confirmar','{huerto,flor,tapizante}',1,'Fruto en primavera; cuelga de la maceta.'),
('lechuga','Lechugas de corte','Lactuca sativa','{media,sol}','temporada','media','sin_confirmar','{huerto}',1,'En primavera y otoño; en verano se espiga.'),
('tomate_cherry','Tomate cherry','Solanum lycopersicum','{sol}','temporada','mucha','toxica','{huerto}',2,'De mayo a octubre, con tutor y seis horas de sol.'),
('pimiento_ornamental','Pimiento ornamental','Capsicum annuum','{sol,media}','temporada','media','toxica','{flor}',1,'De mayo a octubre. El fruto pica.'),
('limonero','Limonero','Citrus × limon','{sol,media}','protege','media','toxica','{arbol,huerto,flor}',3,'Proteger con velo por debajo de 0 °C y resguardar del viento.'),
('olivo','Olivo en maceta','Olea europaea','{sol}','resiste','poca','sin_confirmar','{arbol,verde}',3,'Muy resistente; una maceta grande le dura años.'),
('laurel','Laurel','Laurus nobilis','{sol,media}','resiste','media','toxica','{arbol,seto,aromatica}',3,'Da intimidad y se poda bien.'),
('granado_enano','Granado enano','Punica granatum ''Nana''','{sol}','resiste','poca','sin_confirmar','{flor,verde}',2,NULL),
('jazmin_estrella','Jazmín estrella','Trachelospermum jasminoides','{sol,media}','resiste','media','segura','{trepadora,flor}',2,'Verde todo el año y muy perfumado en mayo y junio.'),
('hiedra','Hiedra','Hedera helix','{media,sombra}','resiste','media','toxica','{trepadora,verde}',1,NULL),
('buganvilla','Buganvilla','Bougainvillea','{sol}','no_hiela','poca','pinchos','{trepadora,flor}',3,NULL),
('rosal_mini','Rosal de maceta','Rosa','{sol,media}','resiste','media','pinchos','{flor}',1,'Florece de abril a noviembre si se cortan las rosas pasadas.'),
('geranio','Geranio','Pelargonium','{sol,media}','protege','poca','toxica','{flor}',1,'Resguardar en invierno.'),
('petunia','Petunia','Petunia × hybrida','{sol,media}','temporada','mucha','sin_confirmar','{flor}',1,'De abril a octubre.'),
('pensamiento','Pensamiento','Viola × wittrockiana','{sol,media}','resiste','media','sin_confirmar','{flor}',1,'Flor de otoño a primavera, también con frío.'),
('hortensia','Hortensia','Hydrangea macrophylla','{media,sombra}','resiste','mucha','toxica','{flor}',2,'Pide sombra a mediodía y riego frecuente.'),
('festuca','Festuca azul','Festuca glauca','{sol,media}','resiste','poca','sin_confirmar','{verde,tapizante}',1,'Da textura y casi no necesita cuidados.'),
('siempreviva','Siempreviva','Sempervivum','{sol,media}','resiste','poca','sin_confirmar','{verde,tapizante}',1,NULL),
('heuchera','Heuchera','Heuchera','{media,sombra}','resiste','media','sin_confirmar','{verde}',1,'Color de hoja todo el año.'),
('boj','Boj','Buxus sempervirens','{media,sombra,sol}','resiste','media','toxica','{seto,verde}',2,NULL),
('aspidistra','Aspidistra','Aspidistra elatior','{sombra,media}','resiste','poca','segura','{verde}',2,'La más dura en sombra; el sol fuerte la quema.'),
('helecho','Helecho','Nephrolepis exaltata','{sombra,media}','no_hiela','mucha','segura','{verde}',2,'Sin viento seco.'),
('citronela','Citronela','Cymbopogon','{sol,media}','protege','media','toxica','{aromatica,verde}',2,'Resguardar en invierno.'),
('aloe','Aloe vera','Aloe vera','{sol,media}','no_hiela','poca','toxica','{verde}',1,NULL),
('echeveria','Echeveria','Echeveria','{sol,media}','no_hiela','poca','sin_confirmar','{verde,tapizante}',1,NULL),
('cactus','Cactus','Cactaceae','{sol}','no_hiela','poca','pinchos','{verde}',1,NULL),
('areca','Palmera areca','Dypsis lutescens','{media}','interior','media','segura','{verde}',3,NULL),
('ixora','Ixora','Ixora coccinea','{media}','interior','media','sin_confirmar','{flor}',1,NULL),
('croton','Croton','Codiaeum variegatum','{media}','interior','media','toxica','{verde}',1,NULL),
('monstera','Monstera','Monstera deliciosa','{media,sombra}','interior','media','toxica','{verde}',2,NULL),
('potos','Potos','Epipremnum aureum','{media,sombra}','interior','poca','toxica','{verde}',1,NULL),
('sansevieria','Sansevieria','Dracaena trifasciata','{media,sombra}','interior','poca','toxica','{verde}',1,NULL),
('filodendro','Filodendro','Philodendron','{media,sombra}','interior','media','toxica','{verde}',1,NULL),
('zamioculca','Zamioculca','Zamioculcas zamiifolia','{media,sombra}','interior','poca','toxica','{verde}',1,NULL),
('ficus','Ficus','Ficus','{media}','interior','media','toxica','{verde}',3,NULL),
('alocasia','Alocasia','Alocasia','{media}','interior','mucha','toxica','{verde}',2,NULL);

INSERT INTO public.producto_etiquetas (product_id, tipo, especie, lugares, estilo, diametro_cm, litros)
SELECT p.id, v.tipo, v.especie, v.lugares::text[], v.estilo, v.cm, v.litros
FROM (VALUES
('2-IN-2021-00-P12','planta','romero','{balcon,terraza,patio,jardin}',NULL,12,NULL),
('2-IN-2025-00-P12','planta','tomillo','{balcon,terraza,patio,jardin}',NULL,12,NULL),
('2-IN-2020-00-P12','planta','albahaca','{interior,balcon,terraza,patio,jardin}',NULL,12,NULL),
('2-IN-2023-00-P12','planta','lavanda','{balcon,terraza,patio,jardin}',NULL,12,NULL),
('2-IN-2022-00-P12','planta','menta','{balcon,terraza,patio,jardin}',NULL,12,NULL),
('2-EX-2030-00-P27','planta','limonero','{balcon,terraza,patio,jardin}',NULL,27,NULL),
('2-EX-2024-00-P17','planta','citronela','{balcon,terraza,patio,jardin}',NULL,17,NULL),
('2-EX-2031-RO-P17','planta','pimiento_ornamental','{balcon,terraza,patio,jardin}',NULL,17,NULL),
('2-EX-2011-VE-P17','planta','helecho','{interior,balcon,terraza,patio}',NULL,17,NULL),
('2-IN-2012-00-P12','planta','echeveria','{interior,balcon,terraza,patio}',NULL,12,NULL),
('2-IN-2013-00-P12','planta','cactus','{interior,balcon,terraza,patio}',NULL,12,NULL),
('2-IN-2014-00-P17','planta','aloe','{interior,balcon,terraza,patio}',NULL,17,NULL),
('2-EX-2009-00-BG','planta','areca','{interior}',NULL,27,NULL),
('2-EX-2010-RO-P17','planta','ixora','{interior}',NULL,17,NULL),
('2-EX-2010-AM-P17','planta','ixora','{interior}',NULL,17,NULL),
('2-EX-2008-00-P17','planta','croton','{interior}',NULL,17,NULL),
('2-EX-2008-00-BM','planta','croton','{interior}',NULL,17,NULL),
('2-IN-2001-00-P17','planta','monstera','{interior}',NULL,17,NULL),
('2-IN-2001-00-P27','planta','monstera','{interior}',NULL,27,NULL),
('2-IN-2002-00-P12','planta','potos','{interior}',NULL,12,NULL),
('2-IN-2002-00-P17','planta','potos','{interior}',NULL,17,NULL),
('2-IN-2003-00-P12','planta','sansevieria','{interior}',NULL,12,NULL),
('2-IN-2003-00-P17','planta','sansevieria','{interior}',NULL,17,NULL),
('2-IN-2004-00-P17','planta','filodendro','{interior}',NULL,17,NULL),
('2-IN-2005-00-P17','planta','zamioculca','{interior}',NULL,17,NULL),
('2-IN-2006-00-P27','planta','ficus','{interior}',NULL,27,NULL),
('2-IN-2007-00-P17','planta','alocasia','{interior}',NULL,17,NULL),
('2-IN-2007-00-P27','planta','alocasia','{interior}',NULL,27,NULL),
('4-BA-4010-TE-P12','maceta',NULL,'{interior,balcon,terraza,patio,jardin}','barro',12,1),
('4-BA-4010-TE-P17','maceta',NULL,'{interior,balcon,terraza,patio,jardin}','barro',17,3),
('4-PL-4005-BL-P17','maceta',NULL,'{interior,balcon,terraza,patio,jardin}','ligera',17,3),
('4-PL-4005-BL-P27','maceta',NULL,'{interior,balcon,terraza,patio,jardin}','ligera',27,10),
('4-LU-4001-BL-P12','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',12,1),
('4-LU-4001-GR-P12','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',12,1),
('4-LU-4002-GR-P17','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',17,3),
('4-LU-4002-BL-P17','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',17,3),
('4-LU-4002-NE-P17','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',17,3),
('4-LU-4003-GR-P27','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',27,10),
('4-LU-4003-BL-P27','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',27,10),
('4-LU-4004-GR-P40','maceta',NULL,'{interior,balcon,terraza,patio}','diseno',40,34),
('4-CE-4011-NA-M','maceta',NULL,'{interior}','cesta',22,NULL),
('4-CE-4011-NA-L','maceta',NULL,'{interior}','cesta',30,NULL),
('5-SU-5001-00-5L','sustrato',NULL,'{interior,balcon,terraza,patio,jardin}','universal',NULL,5),
('5-SU-5001-00-20L','sustrato',NULL,'{interior,balcon,terraza,patio,jardin}','universal',NULL,20),
('5-SU-5002-00-5L','sustrato',NULL,'{interior,balcon,terraza,patio,jardin}','cactus',NULL,5),
('5-RI-5007-VE-KT','riego',NULL,'{balcon,terraza,patio,jardin}','goteo',NULL,NULL),
('5-VI-5005-00-500','abono',NULL,'{balcon,terraza,patio,jardin}','granulado',NULL,NULL),
('5-VI-5004-00-500','abono',NULL,'{interior,balcon,terraza,patio}','liquido',NULL,NULL),
('5-HE-5012-00-S','herramienta',NULL,'{balcon,terraza,patio,jardin}',NULL,NULL,NULL),
('5-HE-5013-00-S','herramienta',NULL,'{balcon,terraza,patio,jardin}',NULL,NULL,NULL),
('5-HE-5014-00-M','herramienta',NULL,'{balcon,terraza,patio,jardin}',NULL,NULL,NULL)
) AS v(sku, tipo, especie, lugares, estilo, cm, litros)
JOIN public.products p ON p.sku = v.sku;
