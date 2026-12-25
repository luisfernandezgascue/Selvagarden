-- «Mis plantas»: dónde vive cada planta, qué le toca y qué se le ha hecho. Cada cliente ve y toca solo lo suyo.
-- Solo añade. Aplicar ANTES de publicar el código que la usa.

-- El código postal lo escribe el cliente. Sirve para el clima y para el reparto de fotos con IA.
ALTER TABLE public.customers ADD COLUMN codigo_postal text CHECK (codigo_postal ~ '^(0[1-9]|[1-4][0-9]|5[0-2])[0-9]{3}$');
GRANT UPDATE (codigo_postal) ON public.customers TO authenticated;

-- Ritmos por especie. Son un punto de partida SIN REVISAR («revisado» sigue en false): los repasa Gaby.
ALTER TABLE public.especies
  ADD COLUMN mirar_invierno smallint CHECK (mirar_invierno BETWEEN 1 AND 90),  -- cada cuántos días mirar la tierra
  ADD COLUMN mirar_verano   smallint CHECK (mirar_verano BETWEEN 1 AND 90),
  ADD COLUMN abono_cada     smallint CHECK (abono_cada BETWEEN 7 AND 365),     -- días; vacío: no hace falta
  ADD COLUMN abono_desde    smallint CHECK (abono_desde BETWEEN 1 AND 12),
  ADD COLUMN abono_hasta    smallint CHECK (abono_hasta BETWEEN 1 AND 12),
  ADD COLUMN maceta_cada    smallint CHECK (maceta_cada BETWEEN 6 AND 120),    -- meses
  ADD COLUMN poda_meses     smallint[] NOT NULL DEFAULT '{}',
  ADD COLUMN otros_nombres  text[] NOT NULL DEFAULT '{}',                      -- cómo la llama la gente, también en América
  ADD COLUMN solo_cuidados  boolean NOT NULL DEFAULT false;                    -- true: la conocemos pero no se usa en «Diseña tu espacio»

UPDATE public.especies e SET mirar_invierno = v.inv, mirar_verano = v.ver, abono_cada = v.ab, abono_desde = v.de, abono_hasta = v.ha, maceta_cada = v.ma, poda_meses = v.po::smallint[]
FROM (VALUES
  ('albahaca',5,2,15,4,9,NULL,'{}'),        ('alocasia',8,4,21,4,9,24,'{}'),          ('aloe',30,14,45,4,9,36,'{}'),
  ('areca',10,5,30,4,9,24,'{}'),            ('aspidistra',18,9,45,4,9,48,'{}'),       ('boj',12,4,30,3,9,36,'{5,9}'),
  ('buganvilla',20,5,15,4,9,24,'{2,3}'),    ('cactus',45,14,30,4,9,36,'{}'),          ('cebollino',8,3,30,4,9,24,'{}'),
  ('citronela',14,4,30,4,9,24,'{3}'),       ('croton',9,5,21,4,9,24,'{}'),            ('echeveria',30,10,45,4,9,24,'{}'),
  ('festuca',15,7,45,3,6,24,'{2,3}'),       ('ficus',12,7,30,4,9,24,'{}'),            ('filodendro',12,7,30,4,9,24,'{}'),
  ('fresa',8,2,15,3,8,24,'{}'),             ('geranio',15,3,15,4,9,24,'{3}'),         ('granado_enano',15,4,30,4,9,36,'{2}'),
  ('helecho',6,3,30,4,9,24,'{}'),           ('heuchera',10,4,45,3,6,24,'{}'),         ('hiedra',12,5,30,4,9,24,'{3}'),
  ('hortensia',8,2,30,3,8,24,'{2,3}'),      ('ixora',8,4,21,4,9,24,'{}'),             ('jazmin_estrella',12,3,30,3,9,36,'{7}'),
  ('laurel',12,4,45,3,9,36,'{5}'),          ('lavanda',20,7,60,3,5,24,'{9}'),         ('lechuga',5,2,21,3,10,NULL,'{}'),
  ('limonero',10,3,21,3,9,36,'{3}'),        ('menta',6,2,30,4,9,12,'{}'),             ('monstera',14,7,30,4,9,24,'{}'),
  ('olivo',20,5,30,3,9,36,'{2,3}'),         ('oregano',15,5,60,4,8,24,'{}'),          ('pensamiento',6,3,21,10,5,NULL,'{}'),
  ('perejil',7,3,30,3,9,NULL,'{}'),         ('petunia',5,2,10,4,9,NULL,'{}'),         ('pimiento_ornamental',6,3,15,4,9,NULL,'{}'),
  ('potos',14,8,30,4,9,24,'{}'),            ('romero',20,6,60,4,8,24,'{}'),           ('rosal_mini',8,2,15,3,9,24,'{2}'),
  ('salvia',15,5,45,4,8,24,'{3}'),          ('sansevieria',28,14,60,4,9,36,'{}'),     ('siempreviva',30,12,NULL,NULL,NULL,24,'{}'),
  ('tomate_cherry',4,2,10,5,9,NULL,'{}'),   ('tomillo',18,6,60,4,8,24,'{}'),          ('zamioculca',28,14,60,4,9,36,'{}')
) AS v(slug,inv,ver,ab,de,ha,ma,po) WHERE v.slug = e.slug;

-- Cómo llama la gente a cada una: si alguien busca «sábila» o «malanga», tiene que salir.
UPDATE public.especies e SET otros_nombres = v.otros FROM (VALUES
  ('aloe', ARRAY['sábila','áloe']),
  ('zamioculca', ARRAY['zamia','planta ZZ']),
  ('alocasia', ARRAY['malanga','oreja de elefante','colocasia']),
  ('potos', ARRAY['poto','pothos','photos']),
  ('sansevieria', ARRAY['lengua de suegra','lengua de tigre','espada de San Jorge']),
  ('monstera', ARRAY['costilla de Adán','cerimán']),
  ('areca', ARRAY['palma areca']),
  ('buganvilla', ARRAY['trinitaria','bugambilia','veranera','Santa Rita']),
  ('geranio', ARRAY['gitanilla','malvón','pelargonio']),
  ('hiedra', ARRAY['yedra']),
  ('menta', ARRAY['hierbabuena']),
  ('jazmin_estrella', ARRAY['falso jazmín','jazmín']),
  ('cactus', ARRAY['cacto','nopal']),
  ('echeveria', ARRAY['suculenta','planta crasa','rosa de alabastro']),
  ('pensamiento', ARRAY['viola']),
  ('filodendro', ARRAY['philodendron']),
  ('lavanda', ARRAY['espliego']),
  ('citronela', ARRAY['hierba limón','limoncillo','malojillo']),
  ('cebollino', ARRAY['ciboulette']),
  ('ficus', ARRAY['ficus benjamina','ficus lyrata','pandurata']),
  ('aspidistra', ARRAY['pilistra','hojas de salón']),
  ('petunia', ARRAY['surfinia']),
  ('pimiento_ornamental', ARRAY['guindilla','ají','chile']),
  ('limonero', ARRAY['limón']),
  ('fresa', ARRAY['frutilla']),
  ('rosal_mini', ARRAY['rosa','rosal']),
  ('ixora', ARRAY['coralito']),
  ('siempreviva', ARRAY['sempervivum']),
  ('boj', ARRAY['buxus']),
  ('tomate_cherry', ARRAY['tomate']),
  ('helecho', ARRAY['helecho de Boston'])
) AS v(slug, otros) WHERE v.slug = e.slug;

-- Plantas que la gente ya tiene en casa y aún no vendemos. Solo para cuidarlas. SIN REVISAR.
INSERT INTO public.especies (slug, nombre, botanico, luz, frio, agua, seguridad, funciones, tamano, mirar_invierno, mirar_verano, abono_cada, abono_desde, abono_hasta, maceta_cada, otros_nombres, solo_cuidados) VALUES
  ('caucho','Ficus elástica','Ficus elastica','{media}','interior','media','toxica','{verde}',3,14,7,30,4,9,24,ARRAY['caucho','gomero','árbol del caucho'],true),
  ('strelitzia','Strelitzia','Strelitzia nicolai','{media,sol}','no_hiela','media','toxica','{verde}',3,12,6,30,4,9,24,ARRAY['strelitzia augusta','estrelicia','ave del paraíso','esterlicia'],true),
  ('orquidea','Orquídea','Phalaenopsis','{media}','interior','media','segura','{flor}',1,9,6,30,4,10,24,ARRAY['phalaenopsis','falenopsis','orquídea mariposa'],true),
  ('espatifilo','Espatifilo','Spathiphyllum','{media,sombra}','interior','mucha','toxica','{flor}',2,8,4,30,4,9,24,ARRAY['lirio de la paz','cuna de Moisés','bandera blanca'],true),
  ('calatea','Calatea','Goeppertia','{media,sombra}','interior','mucha','segura','{verde}',2,7,4,30,4,9,24,ARRAY['calathea','maranta','planta de la oración'],true),
  ('cinta','Cinta','Chlorophytum comosum','{media}','interior','media','segura','{verde}',1,10,5,30,4,9,24,ARRAY['malamadre','lazo de amor'],true),
  ('dracena','Drácena','Dracaena','{media,sombra}','interior','poca','toxica','{verde}',3,16,9,45,4,9,36,ARRAY['tronco de Brasil','palo de Brasil','dracaena marginata'],true),
  ('dieffenbachia','Dieffenbachia','Dieffenbachia','{media,sombra}','interior','media','toxica','{verde}',2,10,6,30,4,9,24,ARRAY['difenbaquia','millonaria'],true),
  ('yuca','Yuca','Yucca gigantea','{sol,media}','no_hiela','poca','toxica','{verde}',3,21,10,45,4,9,36,ARRAY['yuca de interior','yucca'],true),
  ('kentia','Kentia','Howea forsteriana','{media,sombra}','interior','media','segura','{verde}',3,12,7,30,4,9,36,ARRAY['palmera kentia'],true),
  ('cica','Cica','Cycas revoluta','{sol,media}','protege','poca','toxica','{verde}',2,20,9,45,4,9,48,ARRAY['cycas','palma de iglesia','sagú'],true),
  ('flor_pascua','Flor de Pascua','Euphorbia pulcherrima','{media}','interior','media','toxica','{flor}',1,6,4,30,4,9,NULL,ARRAY['poinsettia','ponsetia','pascuero','flor de Navidad'],true),
  ('ciclamen','Ciclamen','Cyclamen persicum','{media}','protege','media','toxica','{flor}',1,5,10,21,10,3,NULL,ARRAY['cyclamen','violeta de los Alpes'],true),
  ('anturio','Anturio','Anthurium andraeanum','{media}','interior','media','toxica','{flor}',2,8,5,30,4,9,24,ARRAY['anthurium','flor de flamenco'],true),
  ('jade','Planta de jade','Crassula ovata','{sol,media}','no_hiela','poca','toxica','{verde}',1,28,14,45,4,9,36,ARRAY['crásula','árbol de jade'],true),
  ('kalanchoe','Kalanchoe','Kalanchoe blossfeldiana','{sol,media}','no_hiela','poca','toxica','{flor}',1,18,9,30,4,9,24,ARRAY['calanchoe','calancoe'],true),
  ('tradescantia','Tradescantia','Tradescantia','{media}','interior','media','toxica','{verde}',1,9,5,30,4,9,12,ARRAY['amor de hombre','zebrina','panameña'],true),
  ('begonia','Begonia','Begonia','{media}','interior','media','toxica','{flor}',1,8,4,21,4,9,24,'{}',true),
  ('violeta_africana','Violeta africana','Saintpaulia','{media}','interior','media','segura','{flor}',1,8,5,30,4,9,24,ARRAY['saintpaulia'],true),
  ('pilea','Pilea','Pilea peperomioides','{media}','interior','media','segura','{verde}',1,10,6,30,4,9,24,ARRAY['planta china del dinero'],true),
  ('peperomia','Peperomia','Peperomia','{media}','interior','poca','segura','{verde}',1,14,8,45,4,9,24,'{}',true),
  ('hoya','Flor de cera','Hoya carnosa','{media}','interior','poca','segura','{trepadora,flor}',1,16,9,30,4,9,36,ARRAY['hoya'],true),
  ('singonio','Singonio','Syngonium podophyllum','{media,sombra}','interior','media','toxica','{verde}',1,9,5,30,4,9,24,ARRAY['syngonium'],true),
  ('cheflera','Cheflera','Heptapleurum arboricola','{media}','interior','media','toxica','{verde}',3,13,7,30,4,9,24,ARRAY['schefflera'],true),
  ('hibisco','Hibisco','Hibiscus rosa-sinensis','{sol}','no_hiela','mucha','segura','{flor}',2,8,3,15,4,9,24,ARRAY['cayena','rosa de China'],true),
  ('azalea','Azalea','Rhododendron','{media,sombra}','resiste','mucha','toxica','{flor}',2,6,3,30,4,8,24,ARRAY['rododendro'],true),
  ('camelia','Camelia','Camellia japonica','{media,sombra}','resiste','media','segura','{flor}',3,9,4,30,3,8,36,'{}',true),
  ('adelfa','Adelfa','Nerium oleander','{sol}','protege','poca','toxica','{flor}',3,15,5,30,4,9,36,ARRAY['laurel rosa','oleandro'],true);

CREATE TABLE public.zonas_cliente (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  nombre      text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 40),
  fuera       boolean NOT NULL,
  luz         text NOT NULL CHECK (luz IN ('sol','media','sombra')),
  llueve      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, customer_id)
);
CREATE INDEX zonas_cliente_cliente_idx ON public.zonas_cliente (customer_id);

CREATE TABLE public.plantas_cliente (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id   uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  nombre        text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 80),
  especie       text REFERENCES public.especies(slug) ON DELETE SET NULL,
  agua          text CHECK (agua IN ('poca','media','mucha')),  -- solo si no se sabe la especie
  product_id    uuid REFERENCES public.products(id) ON DELETE SET NULL,
  compra        text CHECK (length(compra) <= 120),             -- pedido y producto: evita apuntarla dos veces
  unidades      smallint NOT NULL DEFAULT 1 CHECK (unidades BETWEEN 1 AND 999),
  zona_id       uuid,
  maceta        text NOT NULL DEFAULT 'mediana' CHECK (maceta IN ('pequena','mediana','grande','suelo')),
  desde         date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Madrid')::date,
  ritmo         numeric(4,2) NOT NULL DEFAULT 1 CHECK (ritmo BETWEEN 0.5 AND 2.5), -- lo aprendido en esa casa
  secas         smallint NOT NULL DEFAULT 0 CHECK (secas BETWEEN 0 AND 100),
  ultimo_riego  date, ultimo_abono date, ultima_maceta date, ultima_mirada date,
  con_foto      boolean NOT NULL DEFAULT false,                -- ha puesto su propia foto
  aplazado      jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(aplazado) = 'object' AND length(aplazado::text) <= 400),
  estado        text NOT NULL DEFAULT 'bien' CHECK (estado IN ('bien','vigilar','riesgo')),
  motivo        text CHECK (length(motivo) <= 200),
  baja_el       date,
  baja_por      text CHECK (baja_por IN ('muerta','regalada','otra')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, customer_id),
  UNIQUE (customer_id, compra),
  -- una planta no se puede poner en la zona de otra persona
  FOREIGN KEY (zona_id, customer_id) REFERENCES public.zonas_cliente (id, customer_id) ON DELETE SET NULL (zona_id)
);
CREATE INDEX plantas_cliente_zona_idx ON public.plantas_cliente (zona_id, customer_id);
CREATE INDEX plantas_cliente_product_idx ON public.plantas_cliente (product_id);
CREATE INDEX plantas_cliente_especie_idx ON public.plantas_cliente (especie);

CREATE TABLE public.cuidados_hechos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  planta_id   uuid NOT NULL,
  dia         date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Madrid')::date,
  que         text NOT NULL CHECK (que IN ('riego','humeda','abono','maceta','poda','frio','mirada','sitio','sintoma','foto','baja')),
  respuesta   text CHECK (length(respuesta) <= 80),
  nota        text CHECK (length(nota) <= 2000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (planta_id, customer_id) REFERENCES public.plantas_cliente (id, customer_id) ON DELETE CASCADE
);
CREATE INDEX cuidados_hechos_planta_idx ON public.cuidados_hechos (planta_id, created_at DESC);
CREATE INDEX cuidados_hechos_cliente_idx ON public.cuidados_hechos (customer_id);

ALTER TABLE public.zonas_cliente   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plantas_cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cuidados_hechos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zonas_cliente, public.plantas_cliente, public.cuidados_hechos FROM anon, authenticated;
GRANT ALL ON public.zonas_cliente, public.plantas_cliente, public.cuidados_hechos TO service_role;

GRANT SELECT, DELETE ON public.zonas_cliente, public.plantas_cliente, public.cuidados_hechos TO authenticated;
GRANT INSERT (customer_id, nombre, fuera, luz, llueve), UPDATE (nombre, fuera, luz, llueve) ON public.zonas_cliente TO authenticated;
GRANT INSERT (customer_id, nombre, especie, agua, product_id, compra, unidades, zona_id, maceta, desde),
      UPDATE (nombre, especie, agua, unidades, zona_id, maceta, ritmo, secas, ultimo_riego, ultimo_abono, ultima_maceta, ultima_mirada, con_foto, aplazado, estado, motivo, baja_el, baja_por)
      ON public.plantas_cliente TO authenticated;
GRANT INSERT (customer_id, planta_id, dia, que, respuesta, nota) ON public.cuidados_hechos TO authenticated;

DO $$
DECLARE t text; mio text := '(customer_id = (SELECT id FROM public.customers WHERE auth_id = (SELECT auth.uid())))';
BEGIN
  FOREACH t IN ARRAY ARRAY['zonas_cliente','plantas_cliente','cuidados_hechos'] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING %s', t || '_ver', t, mio);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK %s', t || '_poner', t, mio);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING %s', t || '_quitar', t, mio);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['zonas_cliente','plantas_cliente'] LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING %s WITH CHECK %s', t || '_cambiar', t, mio, mio);
  END LOOP;
END $$;

-- La foto que el cliente pone a su planta: privada, una por planta y solo en su carpeta (cliente/planta.jpg).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('plantas', 'plantas', false, 1048576, ARRAY['image/jpeg']) ON CONFLICT (id) DO NOTHING;
CREATE FUNCTION public.es_foto_de_mi_planta(ruta text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.plantas_cliente p JOIN public.customers c ON c.id = p.customer_id
    WHERE c.auth_id = (SELECT auth.uid()) AND ruta = p.customer_id::text || '/' || p.id::text || '.jpg');
$$;
REVOKE ALL ON FUNCTION public.es_foto_de_mi_planta(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_foto_de_mi_planta(text) TO authenticated;
CREATE POLICY plantas_foto_ver     ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'plantas' AND public.es_foto_de_mi_planta(name));
CREATE POLICY plantas_foto_poner   ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'plantas' AND public.es_foto_de_mi_planta(name));
CREATE POLICY plantas_foto_cambiar ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'plantas' AND public.es_foto_de_mi_planta(name)) WITH CHECK (bucket_id = 'plantas' AND public.es_foto_de_mi_planta(name));
CREATE POLICY plantas_foto_borrar  ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'plantas' AND public.es_foto_de_mi_planta(name));
