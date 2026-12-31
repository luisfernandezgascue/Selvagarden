import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { haceUnAno, mantieneNivel } from '../src/lib/doce-meses.js';
import { NIVELES } from '../src/lib/niveles.js';
import { repasarNiveles } from '../api/_lib/niveles-dia.js';

const compra = (dia, total, x = {}) => ({ square_payment_id: `p${dia}`, created_at: `${dia}T10:00:00Z`, total, devuelto: 0, prueba: false, ...x });

test('dice hasta qué día se mantiene el nivel y cuánto falta para no bajar', () => {
  const p = [compra('2027-05-10', 150), compra('2027-09-01', 100)];
  assert.deepEqual(mantieneNivel(p, 'alhambra', '2028-04-20'), { hasta: '2028-05-10', falta: 100, dias: 20 });
  assert.deepEqual(mantieneNivel([...p, compra('2028-04-01', 100)], 'alhambra', '2028-04-20'), { hasta: '2028-09-01', falta: 100, dias: 134 });
  assert.equal(mantieneNivel(p, 'alhambra', '2028-05-10').dias, 0); // el último día
  assert.equal(mantieneNivel(p, 'alhambra', '2028-05-11'), null);
});

test('no cuenta lo que no se ha cobrado, lo devuelto ni las pruebas', () => {
  const p = [compra('2027-05-10', 250)];
  assert.equal(mantieneNivel([{ ...p[0], square_payment_id: null }], 'alhambra', '2027-06-01'), null); assert.equal(mantieneNivel([{ ...p[0], prueba: true }], 'alhambra', '2027-06-01'), null);
  assert.equal(mantieneNivel([{ ...p[0], devuelto: 100 }], 'alhambra', '2027-06-01'), null); assert.equal(mantieneNivel(p, 'sin_nivel', '2027-06-01'), null); assert.equal(mantieneNivel(null, 'alhambra', '2027-06-01'), null);
});

test('la fecha es la de Madrid, también en año bisiesto y con céntimos', () => {
  assert.equal(mantieneNivel([compra('2027-06-01', 200, { created_at: '2027-06-01T22:30:00Z' })], 'alhambra', '2027-07-01').hasta, '2028-06-02');
  assert.equal(haceUnAno('2028-02-29'), '2027-02-28'); assert.equal(mantieneNivel([compra('2027-02-28', 200)], 'alhambra', '2027-07-01').hasta, '2028-02-29'); // igual que la base de datos
  assert.equal(mantieneNivel([compra('2028-02-29', 200)], 'alhambra', '2028-07-01').hasta, '2029-02-28');
  assert.equal(mantieneNivel([compra('2027-05-01', 0.1), compra('2027-05-02', 200)], 'alhambra', '2027-07-01').hasta, '2028-05-02');
});

const ultima = (f) => readdirSync('supabase/migrations').sort().map((m) => readFileSync(`supabase/migrations/${m}`, 'utf8').split(new RegExp(`(?=CREATE (?:OR REPLACE )?FUNCTION public\\.${f}\\b)`)).slice(1).at(-1)).filter(Boolean).at(-1).split('$$;')[0];
test('los umbrales de la app y los de la base de datos son los mismos', () => {
  const sql = ultima('nivel_por_consumo');
  for (const [nivel, { desde }] of Object.entries(NIVELES)) if (desde) assert.match(sql, new RegExp(`>= ${desde} THEN '${nivel}'`));
});

test('el repaso diario corrige en la caja solo a quien cambia de nivel, y un fallo no para a los demás', async () => {
  const puestas = []; const err = console.error; console.error = () => {};
  const db = { rpc: async (f) => { assert.equal(f, 'repasar_niveles'); return { data: [{ square: 'S1', nivel: 'sin_nivel', socio: 'SG-1' }, { square: null, nivel: 'alhambra', socio: 'SG-2' }, { square: 'S3', nivel: 'alhambra', socio: 'SG-3' }] }; } };
  const sq = async (m, ruta, c) => { if (ruta.endsWith('S1')) throw new Error('Square 503'); puestas.push([m, ruta, c.note]); };
  try {
    assert.equal(await repasarNiveles(db, sq), 3); assert.deepEqual(puestas, [['PUT', '/customers/S3', 'ALHAMBRA · 5% descuento · SG-3']]);
    assert.equal(await repasarNiveles({ rpc: async () => ({ error: { message: 'no existe' } }) }, sq), 0); // sin la base de datos nueva, no rompe nada
    assert.equal(await repasarNiveles(db, null), 3);
  } finally { console.error = err; }
});
