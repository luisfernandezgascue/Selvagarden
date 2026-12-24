-- Productos que le faltaban a «Diseña tu espacio». Precios y proveedores PROVISIONALES: revisar antes de abrir.
-- Entran en la app; en Shopify quedan como borrador (en_web = false) y no van a Square (sync_pos = false).
-- Se aplica después de publicar la versión de sync-product.js que entiende «en_web».

INSERT INTO public.product_subfamilies (family_id, codigo, nombre, activo, slug, orden)
SELECT id, 'SL', 'Suelos', true, 'suelos', 90 FROM public.product_families WHERE codigo = '5';

CREATE TEMP TABLE nuevos (sku text, sub text, nombre text, color text, talla text, precio numeric, tipo text, especie text, estilo text,
  cm numeric, largo numeric, ancho numeric, alto numeric, litros numeric, m2 numeric, cubre numeric, luz boolean, visual text, texto text) ON COMMIT DROP;
INSERT INTO nuevos VALUES
('4-LU-4020-AN-J80', 'LU','Jardinera Herstera Balcony','AN','J80', 109,'jardinera',NULL,'metal',NULL,80,25,25,40,NULL,NULL,true,'low rectangular planter in matte anthracite powder-coated steel, clean straight edges','Estrecha y baja, para balcones y barandillas. Acero galvanizado y lacado, con luz led opcional.'),
('4-LU-4020-AN-J100','LU','Jardinera Herstera Balcony','AN','J100',115,'jardinera',NULL,'metal',NULL,100,25,25,50,NULL,NULL,true,'low rectangular planter in matte anthracite powder-coated steel, clean straight edges','Un metro de aromáticas o de flor sin comerse la terraza. Acero galvanizado y lacado, con luz led opcional.'),
('4-LU-4021-AN-J100','LU','Jardinera Herstera Planter 30','AN','J100',186,'jardinera',NULL,'metal',NULL,100,30,50,120,NULL,NULL,true,'tall rectangular planter in matte anthracite powder-coated steel, clean straight edges','Cincuenta centímetros de alto para separar ambientes y dar fondo a la raíz. Se pueden unir varias en línea.'),
('4-LU-4022-AN-J100','LU','Jardinera Herstera Planter 50','AN','J100',249,'jardinera',NULL,'metal',NULL,100,50,50,200,NULL,NULL,true,'large rectangular planter in matte anthracite powder-coated steel, clean straight edges','La grande: cabe un arbolito con sus compañeras. Mejor sobre suelo firme, porque llena pesa mucho.'),
('4-LU-4023-AN-P50', 'LU','Maceta Herstera Cube','AN','P50',179,'maceta',NULL,'metal',50,NULL,50,50,100,NULL,NULL,true,'square cube planter in matte anthracite powder-coated steel, clean straight edges','Un cubo de acero de 50 cm para un olivo, un limonero o un laurel. Con luz led opcional.'),
('4-LU-4023-BL-P50', 'LU','Maceta Herstera Cube','BL','P50',179,'maceta',NULL,'metal',50,NULL,50,50,100,NULL,NULL,true,'square cube planter in matte white powder-coated steel, clean straight edges','Un cubo de acero de 50 cm para un olivo, un limonero o un laurel. Con luz led opcional.'),
('4-LU-4024-00-L40', 'LU','Luz led para jardinera Herstera','00','L40',19,'iluminacion',NULL,'tira',NULL,40,NULL,NULL,NULL,NULL,NULL,false,NULL,'Tira de luz cálida que se sujeta con imanes al acero. Resiste el agua. Necesita transformador.'),
('4-LU-4024-00-L90', 'LU','Luz led para jardinera Herstera','00','L90',20,'iluminacion',NULL,'tira',NULL,90,NULL,NULL,NULL,NULL,NULL,false,NULL,'Tira de luz cálida que se sujeta con imanes al acero. Resiste el agua. Necesita transformador.'),
('4-LU-4025-00-TR',  'LU','Transformador para luz Herstera','00','TR',54,'iluminacion',NULL,'transformador',NULL,NULL,NULL,NULL,NULL,NULL,6,false,NULL,'Alimenta varias tiras de luz de las jardineras Herstera desde un solo enchufe.'),
('4-PL-4026-NE-J80', 'PL','Jardinera Elho Green Basics','NE','J80',6.29,'jardinera',NULL,'ligera',NULL,80,17,14,12,NULL,NULL,false,'simple narrow rectangular balcony trough in matte black recycled plastic','Ligera y con drenaje, para colgar aromáticas o flor en un balcón. Plástico reciclado.'),
('4-PL-4027-TE-J80', 'PL','Jardinera Elho Green Basics XXL','TE','J80',39,'jardinera',NULL,'ligera',NULL,80,39,34,65,NULL,NULL,false,'deep rectangular planter in matte terracotta-coloured recycled plastic','Honda y ligera: buena para huerto y para plantas con más raíz. Plástico reciclado.'),
('4-BA-4010-TE-P27', 'BA','Maceta de barro','TE','P27',22,'maceta',NULL,'barro',27,NULL,NULL,NULL,10,NULL,NULL,false,'plain round terracotta clay pot','Barro de siempre: transpira, pesa lo justo y envejece bien.'),
('4-BA-4010-TE-P40', 'BA','Maceta de barro','TE','P40',49,'maceta',NULL,'barro',40,NULL,NULL,NULL,34,NULL,NULL,false,'large plain round terracotta clay pot','Para un arbolito o un grupo de aromáticas. Barro que transpira y no se vuela.'),
('5-SL-5020-VE-4M',  'SL','Césped artificial 30 mm, rollo de 1 × 4 m','VE','4M',62,'cesped_artificial',NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,NULL,false,NULL,'Pelo de 30 mm, mullido y con drenaje. Cada rollo cubre 4 m².'),
('5-SL-5021-NA-PK',  'SL','Losetas de acacia, 9 piezas de 30 × 30 cm','NA','PK',26,'tarima',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0.81,NULL,false,NULL,'Tarima que se monta a presión, sin herramientas. Cada caja cubre 0,8 m².'),
('5-SL-5022-BL-20K', 'SL','Grava blanca, saco de 20 kg','BL','20K',5,'grava',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0.25,NULL,false,NULL,'Para caminos, macizos y drenaje. Un saco cubre un cuarto de metro cuadrado con 5 cm de grosor.'),
('5-RI-5023-00-15',  'RI','Riego por goteo Gardena para 15 plantas','00','15',36,'riego',NULL,'goteo',NULL,NULL,NULL,NULL,NULL,NULL,15,false,NULL,'Se conecta al grifo y riega hasta 15 plantas gota a gota. Admite programador.'),
('5-RI-5024-00-30',  'RI','Riego por goteo Gardena para 30 plantas','00','30',68,'riego',NULL,'goteo',NULL,NULL,NULL,NULL,NULL,NULL,30,false,NULL,'Se conecta al grifo y riega hasta 30 plantas gota a gota. Admite programador.'),
('5-SU-5001-00-50L', 'SU','Sustrato universal, saco de 50 L','00','50L',12,'sustrato',NULL,'universal',NULL,NULL,NULL,NULL,50,NULL,NULL,false,NULL,'El saco grande, para jardineras y macetas de exterior.'),
('2-EX-2032-00-P12','EX','Salvia','00','P12',4.5,'planta','salvia',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Hoja gris aterciopelada y flor morada en primavera. Sol y poca agua.'),
('2-EX-2033-00-P12','EX','Orégano','00','P12',3.5,'planta','oregano',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Para la cocina y para tapizar el borde de la jardinera. Sol y poca agua.'),
('2-EX-2034-00-P12','EX','Perejil','00','P12',3,'planta','perejil',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'A media sombra y con la tierra fresca. Corta desde fuera y seguirá brotando.'),
('2-EX-2035-00-P12','EX','Cebollino','00','P12',3.5,'planta','cebollino',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Rebrota cada primavera y da una flor lila que también se come.'),
('2-EX-2036-00-P12','EX','Fresa','00','P12',3.5,'planta','fresa',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Cae por el borde de la maceta y da fruto en primavera.'),
('2-EX-2037-00-P12','EX','Geranio','00','P12',4.5,'planta','geranio',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'El clásico del balcón. Sol, poca agua y a cubierto si hiela.'),
('2-EX-2038-MX-P10','EX','Pensamiento','MX','P10',2,'planta','pensamiento',NULL,10,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Color de otoño a primavera, también con frío.'),
('2-EX-2039-VE-P12','EX','Hiedra','VE','P12',5,'planta','hiedra',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Cuelga o trepa en los rincones donde apenas da el sol.'),
('2-EX-2040-MX-P14','EX','Heuchera','MX','P14',8,'planta','heuchera',NULL,14,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Hojas de color todo el año para la media sombra.'),
('2-EX-2041-00-P14','EX','Festuca azul','00','P14',6,'planta','festuca',NULL,14,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Una mata azulada que se mueve con el viento y casi no pide nada.'),
('2-EX-2042-BL-P17','EX','Jazmín estrella','BL','P17',20,'planta','jazmin_estrella',NULL,17,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Trepadora siempre verde, con flor blanca y perfumada a finales de primavera.'),
('2-EX-2043-MX-P17','EX','Hortensia','MX','P17',18,'planta','hortensia',NULL,17,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Para la sombra fresca. En verano, agua a menudo.'),
('2-EX-2044-MX-P12','EX','Rosal mini','MX','P12',6,'planta','rosal_mini',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Florece durante meses si vas cortando las rosas pasadas.'),
('2-EX-2045-00-P27','EX','Olivo','00','P27',49,'planta','olivo',NULL,27,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Un árbol pequeño que vive bien en maceta grande y a pleno sol.'),
('2-EX-2046-00-P22','EX','Laurel','00','P22',29,'planta','laurel',NULL,22,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Da intimidad, se poda bien y acaba en el guiso.'),
('2-EX-2047-00-P17','EX','Aspidistra','00','P17',24,'planta','aspidistra',NULL,17,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'La más sufrida para un rincón en sombra.'),
('2-EX-2048-00-P17','EX','Boj','00','P17',14,'planta','boj',NULL,17,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'Verde todo el año y fácil de recortar.'),
('2-EX-2049-00-P12','EX','Tomate cherry','00','P12',3,'planta','tomate_cherry',NULL,12,NULL,NULL,NULL,NULL,NULL,NULL,false,NULL,'De mayo a octubre, con tutor y mucho sol.');

INSERT INTO public.products (sku, nombre, descripcion, descripcion_editorial, subfamily_id, color, talla, precio_venta, tiene_comision, porcentaje_comision, stock, activo, sync_pos, en_web)
SELECT n.sku, n.nombre, n.texto, n.texto, s.id, n.color, n.talla, n.precio, false, 0, 0, true, false, false
FROM nuevos n JOIN public.product_subfamilies s ON s.codigo = n.sub
JOIN public.product_families f ON f.id = s.family_id AND f.codigo = split_part(n.sku, '-', 1);

INSERT INTO public.producto_etiquetas (product_id, tipo, especie, lugares, estilo, diametro_cm, largo_cm, ancho_cm, alto_cm, litros, m2, cubre, admite_luz, visual, provisional)
SELECT p.id, n.tipo, n.especie, '{balcon,terraza,patio,jardin}', n.estilo, n.cm, n.largo, n.ancho, n.alto, n.litros, n.m2, n.cubre, n.luz, n.visual, true
FROM nuevos n JOIN public.products p ON p.sku = n.sku;

-- Cómo se ven las macetas que ya estaban.
UPDATE public.producto_etiquetas e SET visual = CASE
  WHEN e.estilo = 'barro' THEN 'plain round terracotta clay pot'
  WHEN e.estilo = 'ligera' THEN 'smooth round lightweight pot in matte white'
  ELSE 'minimalist round designer pot in matte ' || CASE p.color WHEN 'BL' THEN 'white' WHEN 'NE' THEN 'black' ELSE 'grey' END END
FROM public.products p WHERE p.id = e.product_id AND e.tipo = 'maceta' AND e.visual IS NULL AND e.estilo IN ('barro','ligera','diseno');

-- Era una regadera con pulverizador, no un goteo.
UPDATE public.producto_etiquetas e SET tipo = 'herramienta', estilo = NULL
FROM public.products p WHERE p.id = e.product_id AND p.sku = '5-RI-5007-VE-KT';
