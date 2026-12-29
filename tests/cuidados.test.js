import test from 'node:test';
import assert from 'node:assert/strict';
import { avisoDeSitio, buscarEspecies, cpValido, cuando, diasEntre, diasParaMirar, estadoDe, hoyISO, macetaDe, provinciaDe, proximaTierra, proximo, repartirPedidos, responder, sumar, tareasDeHoy, tipoDeProducto } from '../src/lib/cuidados.js';
import { SINTOMAS } from '../src/lib/sintomas.js';
import { textoSaldo } from '../src/lib/fotos-ia.js';

const MONSTERA = { slug: 'monstera', nombre: 'Monstera', luz: ['media', 'sombra'], frio: 'interior', agua: 'media', mirar_invierno: 14, mirar_verano: 7, abono_cada: 30, abono_desde: 4, abono_hasta: 9, maceta_cada: 24 };
const BUGANVILLA = { slug: 'buganvilla', nombre: 'Buganvilla', luz: ['sol'], frio: 'no_hiela', agua: 'poca', mirar_invierno: 20, mirar_verano: 5, abono_cada: 15, abono_desde: 4, abono_hasta: 9, maceta_cada: 24 };
const PENSAMIENTO = { slug: 'pensamiento', nombre: 'Pensamiento', luz: ['sol', 'media'], frio: 'resiste', agua: 'media', mirar_invierno: 6, mirar_verano: 3, abono_cada: 21, abono_desde: 10, abono_hasta: 5 };
const especies = [MONSTERA, BUGANVILLA, PENSAMIENTO];
const SALON = { id: 'z1', nombre: 'Salón', fuera: false, luz: 'media', llueve: false }; const TERRAZA = { id: 'z2', nombre: 'Terraza', fuera: true, luz: 'sol', llueve: true };
const planta = (x = {}) => ({ id: 'p1', nombre: 'Monstera', especie: 'monstera', zona_id: 'z1', maceta: 'mediana', ritmo: 1, secas: 0, estado: 'bien', aplazado: {}, desde: '2026-12-01', compra: 'o:p', ...x });
const HOY = '2026-12-26';

test('las fechas no bailan con el cambio de hora ni con la hora del día', () => {
  assert.equal(sumar('2026-03-28', 2), '2026-03-30'); assert.equal(diasEntre('2026-10-24', '2026-10-26'), 2); assert.equal(hoyISO(new Date('2026-12-25T23:30:00Z')), '2026-12-26');
  assert.equal(cuando(HOY, HOY), 'hoy'); assert.equal(cuando('2026-12-27', HOY), 'mañana'); assert.equal(cuando('2026-12-28', HOY), 'el lunes'); assert.equal(cuando('2027-01-14', HOY), 'el 14 de enero');
});

test('código postal y provincia', () => {
  assert.deepEqual(['31195', '01001', '50001', '52001', '00001', '53000', '3119', ''].map(cpValido), [true, true, true, true, false, false, false, false]);
  assert.deepEqual(['31195', '01001', '20001', '22001', '26001', '50001', '52001'].map(provinciaDe), ['Navarra', 'Álava', 'Gipuzkoa', 'Huesca', 'La Rioja', 'Zaragoza', 'Melilla']);
});

test('se mira antes en verano, con sol y en maceta pequeña; después en invierno, a la sombra y con lluvia', () => {
  const d = (p, zona, fecha, especie = MONSTERA, cp = '31001') => diasParaMirar(planta(p), { especie, zona, fecha, cp });
  assert.equal(d({}, SALON, '2026-01-10'), 14); assert.equal(d({}, SALON, '2026-07-10'), 7);
  assert.ok(d({}, { ...SALON, luz: 'sol' }, HOY) < 14); assert.ok(d({}, { ...SALON, luz: 'sombra' }, HOY) > 14); assert.ok(d({ maceta: 'pequena' }, SALON, HOY) < 14); assert.ok(d({ maceta: 'suelo' }, SALON, HOY) > 14);
  assert.ok(d({}, TERRAZA, HOY, BUGANVILLA) > d({}, { ...TERRAZA, llueve: false }, HOY, BUGANVILLA)); assert.ok(d({}, TERRAZA, '2026-07-10', BUGANVILLA, '41001') < d({}, TERRAZA, '2026-07-10', BUGANVILLA));
  for (const agua of ['poca', 'media', 'mucha']) assert.ok(diasParaMirar({ agua, ritmo: 2.5, maceta: 'suelo' }, { fecha: HOY }) <= 60); // sin especie también sabe
  assert.ok(diasParaMirar({ agua: 'mucha', ritmo: 0.5, maceta: 'pequena' }, { fecha: '2026-07-01' }) >= 2);
});

test('aprende: si seguía húmeda, espera más; si está seca tres veces seguidas, mira antes', () => {
  const ctx = { especie: MONSTERA, zona: SALON, cp: '31001', hoy: HOY }; let p = planta({ ultimo_riego: '2026-12-10' });
  const h = responder(p, 'humeda', ctx); assert.equal(h.cambios.ritmo, 1.12); assert.equal(h.cambios.aplazado.tierra, '2026-12-31'); assert.equal(h.hecho.que, 'humeda'); assert.equal(h.cambios.ultimo_riego, undefined);
  for (let i = 0; i < 3; i++) p = { ...p, ...responder(p, 'riego', { ...ctx, hoy: `2026-12-${24 + i}` }).cambios };
  assert.equal(p.ritmo, 0.93); assert.equal(p.secas, 0); assert.equal(p.ultimo_riego, HOY); assert.equal(p.aplazado.tierra, undefined);
  for (let i = 0; i < 40; i++) p = { ...p, ...responder(p, 'humeda', ctx).cambios }; assert.equal(p.ritmo, 2.5); // con tope
});

test('hoy: primero el frío y saber dónde vive; «¿cómo la ves?», de una en una', () => {
  const plantas = [planta({ ultimo_riego: '2026-12-01' }), planta({ id: 'p2', nombre: 'Buganvilla', especie: 'buganvilla', zona_id: 'z2', ultimo_riego: HOY, ultima_mirada: HOY }), planta({ id: 'p3', nombre: 'Otra', zona_id: null }), planta({ id: 'p4', nombre: 'Zeta', ultimo_riego: HOY })];
  const t = tareasDeHoy({ plantas, zonas: [SALON, TERRAZA], especies, cp: '31001', hoy: HOY });
  assert.deepEqual(t.map((x) => `${x.planta.id}-${x.tipo}`), ['p2-frio', 'p3-sitio', 'p1-tierra', 'p1-mirada']);
  assert.match(t[0].texto, /dentro/);
  assert.ok(!tareasDeHoy({ plantas, zonas: [SALON, TERRAZA], especies, cp: '29001', hoy: HOY }).some((x) => x.tipo === 'frio')); // en Málaga no hiela
  const protegida = { ...plantas[1], ...responder(plantas[1], 'frio', { hoy: HOY }).cambios }; assert.equal(protegida.aplazado.frio, '2027-11-01');
  assert.deepEqual(tareasDeHoy({ plantas: [protegida], zonas: [TERRAZA], especies, cp: '31001', hoy: HOY }), []);
});

test('si la acaba de regar, hoy no se le pide nada más; mañana sí', () => {
  const p = planta({ ultimo_riego: HOY }); const de = (hoy) => tareasDeHoy({ plantas: [p], zonas: [SALON], especies, cp: '31001', hoy }).map((t) => t.tipo);
  assert.deepEqual(de(HOY), []); assert.deepEqual(de('2026-12-27'), ['mirada']);
});

test('dejar el frío para más tarde no quita el aviso de riesgo', () => {
  const p = planta({ especie: 'buganvilla', zona_id: 'z2', ultimo_riego: HOY, ultima_mirada: HOY }); const ctx = { zona: TERRAZA, especie: BUGANVILLA, cp: '31001', hoy: HOY };
  const luego = { ...p, ...responder(p, 'luego', { hoy: HOY, motivo: 'frio' }).cambios }; assert.equal(luego.aplazado.frio, '2026-12-29'); assert.equal(estadoDe(luego, ctx).nivel, 'riesgo');
  assert.equal(estadoDe({ ...p, ...responder(p, 'frio', { hoy: HOY }).cambios }, ctx).nivel, 'bien');
});

test('una planta comprada hace meses no se convierte en una lista de reproches', () => {
  const t = tareasDeHoy({ plantas: [planta({ desde: '2026-06-01' })], zonas: [SALON], especies, cp: '31001', hoy: HOY });
  assert.deepEqual(t.map((x) => x.tipo), ['tierra', 'mirada']);
  assert.equal(proximaTierra(planta({ compra: null, desde: HOY }), { especie: MONSTERA, zona: SALON, hoy: HOY }), HOY); // si ya la tenía, se mira hoy
});

test('el abono y la maceta, solo en su época y con la planta sana', () => {
  const tipos = (p, hoy, zonas = [SALON]) => tareasDeHoy({ plantas: [planta({ ultimo_riego: sumar(hoy, -1), ultima_mirada: hoy, ...p })], zonas, especies, cp: '31001', hoy }).map((t) => t.tipo);
  assert.deepEqual(tipos({}, HOY), []); assert.deepEqual(tipos({}, '2027-06-10'), ['abono']); assert.deepEqual(tipos({ estado: 'vigilar' }, '2027-06-10'), []); assert.deepEqual(tipos({ ultima_maceta: '2027-05-20' }, '2027-06-10'), []);
  assert.deepEqual(tipos({ desde: '2024-01-01' }, '2027-04-10'), ['maceta']); assert.deepEqual(tipos({ desde: '2024-01-01' }, HOY), []); assert.deepEqual(tipos({ desde: '2024-01-01', aplazado: { maceta: '2028-03-01', abono: '2028-01-01' } }, '2027-04-10'), []);
  assert.deepEqual(tipos({ especie: 'pensamiento', zona_id: 'z2', desde: '2026-10-01' }, HOY, [TERRAZA]), ['abono']); // su época pasa por fin de año
});

test('el estado siempre lleva su motivo', () => {
  const ctx = (zona, especie = MONSTERA) => ({ zona, especie, cp: '31001', hoy: HOY });
  assert.deepEqual(estadoDe(planta({ ultimo_riego: HOY }), ctx(SALON)), { nivel: 'bien', motivo: '' });
  assert.equal(estadoDe(planta({ ultimo_riego: HOY }), ctx({ ...SALON, luz: 'sol' })).nivel, 'vigilar'); assert.equal(estadoDe(planta({ especie: 'buganvilla' }), ctx(TERRAZA, BUGANVILLA)).nivel, 'riesgo');
  assert.match(avisoDeSitio({ especie: MONSTERA, zona: { luz: 'sol' } }), /demasiado sol/); assert.match(avisoDeSitio({ especie: BUGANVILLA, zona: { luz: 'sombra' } }), /falta sol/); assert.equal(avisoDeSitio({ especie: MONSTERA, zona: SALON }), null);
  const mal = { ...planta(), ...responder(planta(), 'mirada', { hoy: HOY, respuesta: 'mal' }).cambios }; assert.equal(mal.estado, 'riesgo'); assert.equal(mal.aplazado.mirada, '2027-01-02');
  assert.equal(tareasDeHoy({ plantas: [{ ...mal, ultimo_riego: '2027-01-01' }], zonas: [SALON], especies, cp: '31001', hoy: '2027-01-02' })[0].tipo, 'mirada');
  const buena = { ...mal, ...responder(mal, 'mirada', { hoy: '2027-01-02', respuesta: 'bien' }).cambios }; assert.equal(buena.estado, 'bien'); assert.equal(buena.motivo, null); assert.equal(buena.aplazado.mirada, undefined);
});

test('proximo dice qué día toca mirar', () => {
  assert.equal(proximo(planta({ ultimo_riego: '2026-12-14' }), { especie: MONSTERA, zona: SALON, hoy: HOY }).texto, 'Mirar la tierra el lunes'); assert.equal(proximo(planta(), { hoy: HOY }).texto, 'Dinos dónde vive');
});

test('de los pedidos salen las plantas; las flores aparte; macetas y herramientas, fuera', () => {
  const pro = (id, familia, sub, x = {}) => ({ id, sku: `S-${id}`, nombre: id, subfamily: { slug: sub, family: { slug: familia } }, ...x });
  const productos = [pro('mon', 'plantas', 'interior', { talla: 'P27' }), pro('rosa', 'flores', 'flores-cortadas'), pro('ramo', 'arreglos', 'ramos'), pro('barro', 'materos', 'barro'), pro('rara', 'plantas', 'exterior')];
  const etiquetas = [{ product_id: 'mon', tipo: 'planta', especie: 'monstera', diametro_cm: null }, { product_id: 'barro', tipo: 'maceta' }];
  const pedidos = [{ id: 'o1', created_at: '2026-12-20T10:00:00Z', estado: 'entregado', items: [{ product_id: 'mon', cantidad: 1 }, { product_id: 'mon', cantidad: 2 }, { product_id: 'rosa', cantidad: 12 }, { product_id: 'barro' }, { sku: 'S-rara' }, { nombre: 'sin nada' }, null] },
    { id: 'o2', created_at: '2026-10-01T10:00:00Z', estado: 'confirmado', items: [{ product_id: 'ramo' }] }, { id: 'o3', created_at: '2026-12-20T10:00:00Z', estado: 'cancelado', items: [{ product_id: 'mon' }] }, { id: 'o4', items: null }];
  const r = repartirPedidos(pedidos, productos, etiquetas, HOY);
  assert.deepEqual(r.plantas.map((p) => [p.compra, p.especie, p.unidades, p.maceta, p.desde]), [['o1:mon', 'monstera', 3, 'grande', '2026-12-20'], ['o1:rara', null, 1, 'mediana', '2026-12-20']]);
  assert.deepEqual(r.flores.map((f) => [f.producto.id, f.dias]), [['rosa', 6]]); // el ramo de octubre ya no está
  assert.equal(tipoDeProducto(productos[3], etiquetas[1]), 'objeto'); assert.equal(macetaDe({ talla: 'P12' }), 'pequena'); assert.equal(macetaDe({ talla: 'L' }), 'mediana');
});

test('la guía sin IA siempre llega a una respuesta y no nombra tratamientos', () => {
  assert.equal(SINTOMAS.length, 6);
  for (const s of SINTOMAS) { assert.ok(s.pregunta && s.opciones.length === 3 || s.opciones.length === 4, s.id); for (const o of s.opciones) { assert.ok(o.texto && o.causa && o.hacer.length >= 2, `${s.id}-${o.id}`); assert.ok(`${s.id}-${o.id}`.length <= 80); assert.doesNotMatch([o.causa, ...o.hacer].join(' '), /insecticida|fungicida|jab[oó]n|aceite|azufre|cobre|\d+ ?(ml|g|cc)\b/i); } }
});

test('el saldo de fotos se explica sin rodeos', () => {
  assert.equal(textoSaldo({ motivo: 'ok', periodo: 'mes', quedan: 1 }), 'Te quedan 1 foto este mes.'.replace('Te quedan', 'Te queda')); assert.equal(textoSaldo({ motivo: 'ok', periodo: 'dia', quedan: 8, grupo: 'compra' }), 'Te quedan 8 fotos hoy.');
  assert.match(textoSaldo({ motivo: 'mes', maximo: 5 }), /día 1/); assert.equal(textoSaldo(null), '');
});

test('se encuentra la planta por el nombre que usa cada uno', () => {
  const lista = [{ slug: 'aloe', nombre: 'Aloe vera', botanico: 'Aloe vera', otros_nombres: ['sábila', 'áloe'] }, { slug: 'alocasia', nombre: 'Alocasia', botanico: 'Alocasia', otros_nombres: ['malanga'] }, { slug: 'zamioculca', nombre: 'Zamioculca', botanico: 'Zamioculcas zamiifolia', otros_nombres: ['zamia'] },
    { slug: 'strelitzia', nombre: 'Strelitzia', botanico: 'Strelitzia nicolai', otros_nombres: ['strelitzia augusta'] }, { slug: 'caucho', nombre: 'Ficus elástica', botanico: 'Ficus elastica', otros_nombres: ['caucho'] }];
  const primera = (q) => { const [r] = buscarEspecies(lista, q); return r && [r.especie.slug, r.como]; };
  assert.deepEqual(primera('sabila'), ['aloe', 'sábila']); assert.deepEqual(primera('Malangas'), ['alocasia', 'malanga']); assert.deepEqual(primera('zamia'), ['zamioculca', 'zamia']); assert.deepEqual(primera('strelitzia augusta')[0], 'strelitzia'); assert.equal(primera('strelizia augusta')[0], 'strelitzia'); assert.equal(primera('alocacia')[0], 'alocasia'); assert.deepEqual(primera('CAUCHO'), ['caucho', 'caucho']); assert.deepEqual(primera('ficus'), ['caucho', undefined]);
  assert.equal(buscarEspecies(lista, '').length, 5); assert.deepEqual(buscarEspecies(lista, 'xyz'), []);
});
