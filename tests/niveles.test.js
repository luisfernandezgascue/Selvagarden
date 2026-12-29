import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NIVELES, levelProgress, nivelInfo, textoDescuento } from '../src/lib/niveles.js';
import { DESCUENTOS, sincronizarDescuentos } from '../api/_lib/square-sync.js';

test('descuentos del 3, 5 y 8 %, y quien no tiene nivel no lleva descuento', () => {
  assert.deepEqual(Object.values(NIVELES).map((n) => n.descuento), [0, 3, 5, 8]);
  assert.equal(nivelInfo('otro').descuento, 0); assert.equal(nivelInfo(undefined).label, 'Sin nivel');
  assert.equal(textoDescuento('babilonia'), '8% descuento'); assert.equal(textoDescuento('sin_nivel'), 'Sin descuento');
});

test('cuánto falta para el nivel siguiente, también justo en el límite', () => {
  assert.deepEqual(levelProgress(null), { pct: 0, current: 'sin_nivel', next: 'alhambra', nextAt: 200, remaining: 200 });
  assert.equal(levelProgress(199.99).current, 'sin_nivel'); assert.equal(levelProgress(200).current, 'alhambra');
  assert.deepEqual(levelProgress(400), { pct: 0.5, current: 'alhambra', next: 'versailles', nextAt: 600, remaining: 200 });
  assert.equal(levelProgress(600).next, 'babilonia'); assert.deepEqual(levelProgress(1500), { pct: 1, current: 'babilonia', next: null, nextAt: null, remaining: 0 });
});

test('la app y la base de datos dicen lo mismo', () => {
  const ultima = (funcion) => readdirSync('supabase/migrations').sort().map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).filter((s) => s.includes(`FUNCTION public.${funcion}(`) && s.includes('CREATE')).at(-1);
  const sql = ultima('descuento_de_nivel');
  for (const [nivel, { descuento }] of Object.entries(NIVELES)) if (descuento) assert.match(sql, new RegExp(`WHEN '${nivel}' THEN ${descuento}\\b`));
  for (const f of ['registrar_venta_square', 'anotar_devolucion_square']) { const s = ultima(f); assert.match(s, /descuento_activo = public\.descuento_de_nivel\(nivel_lealtad\)/); assert.doesNotMatch(s, /THEN 15\b/); }
});

test('nadie más escribe porcentajes de nivel por su cuenta', () => {
  for (const f of ['src/screens/MiTarjeta.jsx', 'src/screens/Tienda.jsx', 'src/context/CustomerContext.jsx', 'src/lib/auth.js', 'api/_lib/venta-square.js', 'api/_lib/square-sync.js']) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /\b(5|10|15) ?% descuento|\[5, ?10, ?15\]|descuento: \d/, f);
  }
});

const caja = (nombres) => { const objects = nombres.map(([name, percentage], i) => ({ type: 'DISCOUNT', id: `D${i}`, version: 7, created_at: 'x', present_at_all_locations: true, discount_data: { name, discount_type: 'FIXED_PERCENTAGE', percentage } })); const envios = [];
  return { envios, sq: async (_, ruta, c) => { if (ruta === '/catalog/search') return structuredClone({ objects }); envios.push(...c.batches[0].objects); return {}; } }; };

test('la caja: los tres descuentos que hay se cambian, no se añaden otros', async () => {
  const c = caja([['Alhambra 5%', '5.0'], ['Versailles 10%', '10.0'], ['Babilonia 15%', '15.0'], ['Empleados 20%', '20.0']]);
  const mirar = await sincronizarDescuentos({ sq: c.sq, aplicar: false }); assert.deepEqual([mirar.creados, mirar.actualizados, mirar.iguales, c.envios.length], [0, 3, 0, 0]);
  await sincronizarDescuentos({ sq: c.sq, aplicar: true });
  assert.deepEqual(c.envios.map((o) => [o.id, o.version, o.discount_data.name, o.discount_data.percentage, o.present_at_all_locations, o.created_at]), [['D0', 7, 'Alhambra 3%', '3.0', true, undefined], ['D1', 7, 'Versailles 5%', '5.0', true, undefined], ['D2', 7, 'Babilonia 8%', '8.0', true, undefined]]);
});

test('la caja: al día no toca nada, vacía los crea y avisa si hay dos del mismo nivel', async () => {
  const bien = DESCUENTOS.map((d) => [d.name, d.percentage]);
  assert.equal((await sincronizarDescuentos({ ...caja(bien), aplicar: true })).iguales, 3);
  assert.equal((await sincronizarDescuentos({ ...caja([]), aplicar: true })).creados, 3);
  const dos = await sincronizarDescuentos({ ...caja([...bien, ['Babilonia 15%', '15.0']]), aplicar: true }); assert.deepEqual([dos.iguales, dos.actualizados], [3, 0]); assert.match(dos.avisos[0], /Babilonia/);
});
