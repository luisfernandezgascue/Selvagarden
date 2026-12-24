import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validarRespuestas, resumirRespuestas, especiesPosibles, sanearPropuesta, calcular, ajustarPresupuesto, elegirMaceta, macetasSustituidas, recipientesPosibles, cambiarRecipiente, elegirTierra, elegirRiego, luces, huella, avisos, maxMacetas, cuantasMacetas,
} from '../src/lib/diseno.js';
import { describirEscena } from '../api/_lib/escena.js';
import { prepararResultado, instrucciones, mensajeCliente, ESQUEMA } from '../api/disenar.js';

const todos = ['balcon', 'terraza', 'patio', 'jardin'];
const e = (slug, luz, frio, seguridad, tamano, nombre = slug) => ({ slug, nombre, botanico: slug, luz, frio, agua: 'poca', seguridad, funciones: ['verde'], tamano, nota: null });
const especies = [
  e('romero', ['sol', 'media'], 'resiste', 'segura', 1, 'Romero'), e('lavanda', ['sol', 'media'], 'resiste', 'toxica', 1, 'Lavanda'), e('jazmin', ['sol', 'media'], 'resiste', 'segura', 2, 'Jazmín'),
  e('limonero', ['sol', 'media'], 'protege', 'toxica', 3, 'Limonero'), e('aspidistra', ['sombra', 'media'], 'resiste', 'segura', 2, 'Aspidistra'), e('monstera', ['media'], 'interior', 'toxica', 2, 'Monstera'),
];
const p = (sku, tipo, precio_venta, extra = {}) => ({ id: sku, sku, nombre: sku, tipo, precio_venta, lugares: todos, ...extra });
const productos = [
  p('ROM', 'planta', 4.5, { especie: 'romero', diametro_cm: 12 }), p('LAV', 'planta', 5, { especie: 'lavanda', diametro_cm: 12 }), p('LIM', 'planta', 45, { especie: 'limonero', diametro_cm: 27 }),
  p('BAR17', 'maceta', 14, { estilo: 'barro', diametro_cm: 17, litros: 3 }), p('LIG27', 'maceta', 28, { estilo: 'ligera', diametro_cm: 27, litros: 10 }), p('LIG17', 'maceta', 15, { estilo: 'ligera', diametro_cm: 17, litros: 3 }),
  p('DIS17', 'maceta', 28, { estilo: 'diseno', diametro_cm: 17, litros: 3 }), p('DIS27', 'maceta', 55, { estilo: 'diseno', diametro_cm: 27, litros: 10 }), p('DIS40', 'maceta', 95, { estilo: 'diseno', diametro_cm: 40, litros: 34 }),
  p('CESTA', 'maceta', 1, { estilo: 'cesta', diametro_cm: 27, lugares: ['interior'] }),
  p('T5', 'sustrato', 6, { estilo: 'universal', litros: 5 }), p('T20', 'sustrato', 18, { estilo: 'universal', litros: 20 }), p('GOTEO', 'riego', 22),
];
const abuela = {
  espacio: 'terraza', lugar: { municipio: ' Zaragoza ', invierno: 'alguna' }, medidas: { largo: '6', fondo: '3,5' }, base: ['macetas'], uso: ['comer', 'huerto'],
  sol: { mira: 'este', sombra: 'nada' }, convive: ['nadie'], tiempo: 'normal', agua: 'si', presupuesto: '400', notas: '',
};
const r = validarRespuestas(abuela);
const conj = (tamano, repeticiones, plantas, zona = 'casa') => ({ zona, tamano, repeticiones, plantas: plantas.map(([especie, unidades]) => ({ especie, unidades })), motivo: 'x' });
const ia = (conjuntos, extra = {}) => ({ tipo: 'facil', titulo: 't', idea: 'i', estilo: 'barro', suelo: { tipo: 'ninguno', m2: 0 }, conjuntos, cuidados: ['a'], minutos_semana: 20, ...extra });
const posibles = (x) => especiesPosibles(x, especies, productos);

test('las respuestas se limpian y lo que falta se dice en español', () => {
  assert.deepEqual(r.medidas, { largo: 6, fondo: 3.5 }); assert.equal(r.lugar.municipio, 'Zaragoza');
  assert.throws(() => validarRespuestas({ ...abuela, medidas: { largo: 'x', fondo: 2 } }), /medidas/);
  assert.throws(() => validarRespuestas({ ...abuela, base: ['piscina'] }), /imaginas/);
  assert.deepEqual(validarRespuestas({ ...abuela, convive: ['nadie', 'perro'] }).convive, ['perro']);
  assert.equal(resumirRespuestas(r).medidas, '6 × 3,5 m');
});

test('solo plantas que aguantan la luz y el frío del sitio', () => {
  assert.deepEqual(posibles(r).map((x) => x.slug).sort(), ['aspidistra', 'jazmin', 'lavanda', 'limonero', 'romero']);
  assert.ok(!posibles({ ...r, lugar: { invierno: 'hiela' } }).some((x) => x.slug === 'limonero'));
  assert.deepEqual(posibles({ ...r, sol: { mira: 'norte', sombra: 'nada' } }).map((x) => x.slug), ['aspidistra']);
  assert.ok(posibles(r)[0].disponible, 'primero las que tenemos');
});

test('con niños o mascotas, solo las contrastadas como seguras', () => {
  for (const quien of ['ninos', 'perro', 'gato']) assert.deepEqual(posibles({ ...r, convive: [quien] }).map((x) => x.slug).sort(), ['aspidistra', 'jazmin', 'romero']);
  const s = sanearPropuesta(ia([conj('mediana', 1, [['lavanda', 2], ['romero', 1]])]), r, posibles({ ...r, convive: ['gato'] }), productos);
  assert.deepEqual(s.conjuntos[0].plantas, [{ especie: 'romero', unidades: 1 }]);
});

test('lo que propone la IA se recorta a lo que cabe', () => {
  const s = sanearPropuesta(ia([conj('pequena', 2, [['limonero', 1], ['romero', 9]]), conj('mediana', 500, [['romero', 9]]), conj('mediana', 1, [['inventada', 1]])], { suelo: { tipo: 'cesped_natural', m2: 900 } }), r, posibles(r), productos);
  assert.equal(s.conjuntos[0].tamano, 'grande'); assert.deepEqual(s.conjuntos[0].plantas.map((x) => x.unidades), [1, 2]);
  assert.equal(s.conjuntos[1].plantas[0].unidades, 3); assert.equal(s.conjuntos.length, 2);
  assert.ok(cuantasMacetas(s) <= maxMacetas(r)); assert.equal(s.suelo, null, 'no pidió césped');
  assert.equal(sanearPropuesta(ia([conj('mediana', 1, [['romero', 1]])], { suelo: { tipo: 'grava', m2: 900 } }), { ...r, base: ['grava'] }, posibles(r), productos).suelo.m2, 21);
});

test('el precio sale del catálogo, sumado a mano', () => {
  const s = { ...ia([conj('pequena', 2, [['romero', 1]]), conj('grande', 1, [['limonero', 1], ['jazmin', 1]])]), estilo: 'barro', suelo: { tipo: 'grava', m2: 5 }, riego: true };
  const c = calcular(s, productos, especies);
  // 2 romeros 9 + limonero 45 + 2 macetas de barro 28 + grande 95 (solo la hay de diseño) + tierra 40×1,1=44 L → 2×20+1×5 = 42 + goteo 22
  assert.equal(c.litros, 44); assert.equal(c.total, 9 + 45 + 28 + 95 + 42 + 22);
  assert.deepEqual(c.faltan, [{ nombre: 'Jazmín', unidades: 1 }]); assert.deepEqual(c.aparte, [{ nombre: 'Grava o piedra', m2: 5 }]);
  assert.ok(!c.lineas.some((l) => l.producto.sku === 'CESTA'), 'las cestas son de interior');
});

const herstera = [
  p('BALC80', 'jardinera', 109, { estilo: 'metal', largo_cm: 80, ancho_cm: 25, alto_cm: 25, litros: 40, admite_luz: true }), p('PL30', 'jardinera', 186, { estilo: 'metal', largo_cm: 100, ancho_cm: 30, alto_cm: 50, litros: 120, admite_luz: true }),
  p('ELHO', 'jardinera', 6, { estilo: 'ligera', largo_cm: 80, ancho_cm: 17, alto_cm: 14, litros: 12 }), p('CUBO', 'maceta', 179, { estilo: 'metal', diametro_cm: 50, litros: 100, admite_luz: true }),
  p('LED40', 'iluminacion', 19, { estilo: 'tira', largo_cm: 40 }), p('LED90', 'iluminacion', 20, { estilo: 'tira', largo_cm: 90 }), p('TRAFO', 'iluminacion', 54, { estilo: 'transformador', cubre: 6 }),
  p('CESPED', 'cesped_artificial', 25, { m2: 2 }), p('GOTEO15', 'riego', 36, { cubre: 15 }), p('GOTEO30', 'riego', 68, { cubre: 30 }),
];
const con = [...productos.filter((x) => x.tipo !== 'riego'), ...herstera];

test('las jardineras se eligen por estilo y medida, y el césped se calcula solo', () => {
  assert.equal(elegirMaceta(con, 'metal', 'jardinera').sku, 'BALC80'); assert.equal(elegirMaceta(con, 'metal', 'jardinera_grande').sku, 'PL30'); assert.equal(elegirMaceta(con, 'metal', 'grande').sku, 'CUBO');
  assert.equal(elegirMaceta(con, 'barro', 'jardinera').sku, 'ELHO', 'sin jardinera de barro, la más barata'); assert.equal(elegirMaceta(productos, 'barro', 'jardinera'), null);
  assert.deepEqual(macetasSustituidas({ estilo: 'barro', conjuntos: [{ tamano: 'mediana' }, { tamano: 'jardinera' }] }, con), ['mediana (ligera)', 'jardinera (ligera)']);
  assert.deepEqual(macetasSustituidas({ estilo: 'ligera', conjuntos: [{ tamano: 'mediana' }, { tamano: 'tierra' }] }, con), []);
  const c = calcular({ ...ia([conj('pequena', 1, [['romero', 1]])]), suelo: { tipo: 'cesped_artificial', m2: 10 } }, con, especies);
  assert.equal(c.lineas.find((l) => l.producto.sku === 'CESPED').unidades, 6); assert.equal(c.aparte.length, 0);
  assert.deepEqual(calcular(ia([conj('jardinera', 2, [['romero', 4]])]), productos, especies).faltan, [{ nombre: 'Jardinera', unidades: 2 }]);
});

test('la luz: una tira que quepa por jardinera y los transformadores justos', () => {
  const x = { ...ia([conj('jardinera', 2, [['romero', 4]]), conj('jardinera_grande', 5, [['romero', 4]]), conj('pequena', 3, [['romero', 1]])]), estilo: 'metal' };
  assert.deepEqual(luces(x, con).map((l) => [l.producto.sku, l.unidades]), [['LED40', 2], ['LED90', 5], ['TRAFO', 2]]);
  assert.deepEqual(luces({ ...x, estilo: 'ligera', conjuntos: [conj('jardinera', 2, [['romero', 1]])] }, con), []); assert.deepEqual(luces(x, productos), []);
  assert.equal(Math.round(calcular({ ...x, luz: true }, con, especies).total - calcular(x, con, especies).total), 2 * 19 + 5 * 20 + 2 * 54);
});

test('el goteo llega a todas las macetas', () => {
  const k = (x) => { const e2 = elegirRiego(ia(x), con); return [e2.producto.sku, e2.unidades]; };
  assert.deepEqual(k([conj('pequena', 5, [['romero', 1]])]), ['GOTEO15', 1]); assert.deepEqual(k([conj('jardinera', 5, [['romero', 1]])]), ['GOTEO30', 1]); assert.deepEqual(k([conj('jardinera', 9, [['romero', 1]])]), ['GOTEO30', 2]);
});

test('en un balcón no van jardineras grandes, y en altura se avisa de su peso y del de la grava', () => {
  const x = ia([conj('jardinera_grande', 9, [['romero', 4]])], { suelo: { tipo: 'grava', m2: 5 } }); const b = { ...r, espacio: 'balcon' }; const g = { ...r, base: ['grava'] };
  assert.equal(sanearPropuesta(x, b, posibles(b), con).conjuntos[0].tamano, 'jardinera');
  const s = sanearPropuesta({ ...x, estilo: 'metal' }, g, posibles(g), con); const c = calcular(s, con, especies);
  assert.equal(s.conjuntos[0].tamano, 'jardinera_grande'); assert.ok(s.conjuntos[0].repeticiones * 1.2 <= 6 + 7); assert.equal(c.pesoMayor, 168);
  assert.match(avisos(s, g, c).join(' '), /grava pesa.*168 kg/s);
});

test('se puede cambiar una maceta por una jardinera y se llena con sus plantas', () => {
  const c = conj('mediana', 2, [['romero', 2], ['lavanda', 1]]);
  const n = cambiarRecipiente(c, { tamano: 'jardinera', estilo: 'metal' }, especies);
  assert.deepEqual(n.plantas.map((x) => x.unidades), [3, 2]); assert.equal(n.repeticiones, 2);
  assert.equal(calcular({ ...ia([n]), estilo: 'barro' }, con, especies).lineas.find((l) => l.grupo === 'Macetas').producto.sku, 'BALC80', 'manda el estilo del grupo');
  assert.equal(cambiarRecipiente(conj('grande', 1, [['limonero', 1]]), { tamano: 'mediana', estilo: 'barro' }, especies), null, 'un limonero no cabe');
  assert.deepEqual(macetasSustituidas({ estilo: 'barro', conjuntos: [n] }, con), []);
  assert.ok(!recipientesPosibles({ ...r, espacio: 'balcon' }, con).some((o) => o.tamano === 'jardinera_grande')); assert.ok(recipientesPosibles(r, con).some((o) => o.producto.sku === 'PL30'));
  assert.equal(sanearPropuesta(ia([n]), r, posibles(r), con).conjuntos[0].estilo, 'metal', 'se conserva al cambiar una planta');
});

test('la huella cambia con lo que se ve y no con el texto', () => {
  const x = ia([conj('pequena', 1, [['romero', 1]])]);
  assert.equal(huella(x), huella({ ...x, titulo: 'otro', riego: true })); assert.notEqual(huella(x), huella({ ...x, luz: true })); assert.notEqual(huella(x), huella({ ...x, estilo: 'ligera' }));
});

test('la tierra se compra en los sacos más baratos', () => {
  const coste = (l) => elegirTierra(productos, l).reduce((s, x) => s + x.producto.precio_venta * x.unidades, 0);
  assert.deepEqual([coste(4), coste(12), coste(16), coste(21), coste(40)], [6, 18, 18, 24, 36]);
});

test('se ajusta al presupuesto sin quedarse en nada', () => {
  const s = sanearPropuesta(ia([conj('mediana', 4, [['romero', 3]]), conj('grande', 2, [['limonero', 1]]), conj('pequena', 4, [['lavanda', 1]])], { estilo: 'diseno' }), r, posibles(r), productos);
  assert.ok(calcular(s, productos, especies).total > 400);
  const a = ajustarPresupuesto(s, 400, productos, especies); const total = calcular(a, productos, especies).total;
  assert.ok(total <= 400 && total > 250, String(total)); assert.ok(a.conjuntos.length >= 2);
  assert.equal(ajustarPresupuesto(s, null, productos, especies), s);
});

test('si se recorta por presupuesto, se dice y no quedan consejos de lo que ya no está', () => {
  const s = sanearPropuesta(ia([conj('pequena', 1, [['romero', 1]]), conj('pequena', 1, [['lavanda', 1]]), conj('grande', 1, [['limonero', 1]])], { cuidados: ['Tapa el limonero', 'Riega poco'] }), r, posibles(r), productos);
  const a = ajustarPresupuesto(s, 100, productos, especies);
  assert.deepEqual(a.quitadas, ['Limonero']); assert.deepEqual(a.cuidados, ['Riega poco']); assert.match(avisos(a, r, calcular(a, productos, especies)).join(), /fuera: limonero/);
});

test('en tierra solo en un jardín: sin maceta y sin contar en el peso', () => {
  const c = ia([conj('tierra', 2, [['romero', 12]])]);
  assert.equal(sanearPropuesta(c, r, posibles(r), productos).conjuntos[0].tamano, 'grande');
  const j = { ...r, espacio: 'jardin' }; const s = sanearPropuesta(c, j, posibles(j), productos); const n = calcular(s, productos, especies);
  assert.equal(s.conjuntos[0].plantas[0].unidades, 12); assert.equal(n.peso, 0); assert.ok(!n.lineas.some((l) => l.grupo === 'Macetas')); assert.equal(n.faltan.length, 0);
  assert.match(instrucciones(j, posibles(j), productos), /Es un jardín/);
});

test('avisa del peso y del césped natural en altura, y no en un jardín', () => {
  const s = { ...ia([conj('grande', 4, [['limonero', 1]], 'borde')]), suelo: { tipo: 'cesped_natural', m2: 10 } };
  const c = calcular(s, productos, especies);
  assert.match(avisos(s, r, c).join(' '), /técnico.*kg.*barandilla/s); assert.deepEqual(avisos(s, { ...r, espacio: 'jardin' }, c), []);
});

test('de la respuesta de la IA salen como mucho tres propuestas distintas y ordenadas', () => {
  const x = ia([conj('mediana', 2, [['romero', 3]])]);
  const out = prepararResultado({ entendido: 'ok', propuestas: [{ ...x, tipo: 'todo_el_ano' }, x, x, { ...x, tipo: 'vivir', conjuntos: [] }] }, r, { especies, productos });
  assert.deepEqual(out.propuestas.map((q) => q.tipo), ['facil', 'todo_el_ano']);
});

test('las instrucciones llevan el límite y las plantas, y la nota del cliente va aparte', () => {
  const t = instrucciones(r, posibles(r), productos);
  assert.match(t, /400 €/); assert.match(t, /romero: Romero/); assert.doesNotMatch(t, /monstera/); assert.doesNotMatch(t, /undefined|NaN/);
  assert.match(mensajeCliente({ ...r, notas: 'Quitar el toldo' }), /<nota_del_cliente>Quitar el toldo</);
  assert.equal(ESQUEMA.additionalProperties, false);
});

test('la escena para la imagen lleva lo elegido, con sus medidas y su luz', () => {
  const x = { ...ia([conj('jardinera', 2, [['romero', 4]], 'borde'), conj('pequena', 1, [['romero', 1]], 'esquinas')], { suelo: { tipo: 'cesped_artificial', m2: 6 } }), estilo: 'metal', luz: true };
  const c = { especies, productos: con }; const t = describirEscena(x, r, c, true);
  assert.match(t, /2 x .*80 cm long, 25 cm deep and 25 cm high; against the railing/); assert.match(t, /exactly 3 new containers/); assert.match(t, /in one corner only/); assert.match(t, /LED strips are on/); assert.match(t, /about 6 of the 21 square metres/);
  assert.doesNotMatch(t, /undefined|NaN|null/); assert.doesNotMatch(describirEscena({ ...x, luz: false }, r, c, false), /LED|dusk/);
});
