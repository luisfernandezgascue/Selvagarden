// Un proyecto por trabajo de jardín: cuentas del presupuesto y de la rentabilidad. Sin conexión: lo usan la app y el servidor.
export const ESTADOS_PROYECTO = { valorando: 'Por valorar', presupuestado: 'Esperando respuesta', aceptado: 'Aceptado', en_curso: 'En marcha', terminado: 'Terminado', perdido: 'No salió' };
export const ESTADOS_PRESUPUESTO = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'No aceptado', anulado: 'Sustituido' };
export const TIPOS_LINEA = { mano_obra: ['Mano de obra', 'h'], material: ['Plantas y material', 'ud'], desplazamiento: ['Desplazamiento', 'ud'], otro: ['Otro', 'ud'] };
export const IVAS = [21, 10, 4, 0]; // el de cada cosa lo confirma la gestoría
export const MAX_LINEAS = 60;
/** Lo que se apunta en la visita: [texto, opciones] o [texto] si se escribe. */
export const FICHA = {
  sol: ['Sol', ['Pleno sol', 'Medio día', 'Sombra']], riego: ['Riego', ['No hay', 'Manguera', 'Goteo', 'Aspersores']], suelo: ['Tierra', ['Arcillosa', 'Normal', 'Arenosa', 'Maceta o jardinera']],
  acceso: ['Acceso para máquinas', ['Fácil', 'Estrecho', 'Por dentro de casa']], agua: ['Toma de agua', ['Sí', 'No']], luz: ['Enchufe fuera', ['Sí', 'No']], pide: ['Qué quiere el cliente'], notas: ['Notas de la visita'],
};
export const numeroProyecto = (p) => `PR-${String(p.numero).padStart(4, '0')}`; export const numeroPresupuesto = (p) => `P-${String(p.numero).padStart(4, '0')}`;
const c = (n) => Math.round((Number(n) + Number.EPSILON) * 100); const e = (n) => n / 100;
export const baseLinea = (l) => e(c(Number(l.cantidad) * Number(l.precio)));

/** Base, IVA por tipo y total, en euros con dos decimales. El IVA se calcula sobre la suma de cada tipo, no línea a línea. */
export function totales(lineas, visita = 0) {
  const por = new Map(); for (const l of lineas) por.set(Number(l.iva), (por.get(Number(l.iva)) || 0) + c(baseLinea(l)));
  const ivas = [...por].sort((a, b) => b[0] - a[0]).map(([tipo, base]) => ({ tipo, base: e(base), cuota: e(Math.round(base * tipo / 100)) })); const base = ivas.reduce((s, x) => s + c(x.base), 0); const iva = ivas.reduce((s, x) => s + c(x.cuota), 0); const descuento = Math.min(c(visita), base + iva);
  return { base: e(base), iva: e(iva), total: e(base + iva), ivas, descuento: e(descuento), pagar: e(base + iva - descuento) };
}
const sinIva = (n) => Number(n) / 1.21;
/**
 * Rentabilidad del proyecto, sin IVA. ingresos: presupuesto aceptado, más las citas firmadas fuera de él, más las reservas cobradas al cancelar; la visita descontada no cuenta dos veces.
 * incompleta: hay horas o material sin coste puesto, así que el margen sale mejor de lo que es.
 */
export function rentabilidad({ presupuestos = [], servicios = [], costes = [], facturas = [] }) {
  const ok = presupuestos.filter((p) => p.estado === 'aceptado'); const r = (n) => Math.round(n * 100) / 100;
  const ingresos = r(ok.reduce((s, p) => s + Number(p.base) - sinIva(p.descuento || 0), 0) + servicios.reduce((s, x) => s + (x.estado === 'firmado' && !x.presupuesto_id ? sinIva(x.importe) : x.estado === 'cancelado' ? sinIva(x.retenido || 0) : 0), 0));
  const suma = (t) => r(costes.filter((x) => t.includes(x.tipo)).reduce((s, x) => s + Number(x.cantidad) * Number(x.coste || 0), 0)); const horas = suma(['horas']); const material = suma(['material']); const otros = suma(['otro']); const coste = r(horas + material + otros);
  const previstas = ok.flatMap((p) => p.lineas).filter((l) => l.tipo === 'mano_obra' && l.unidad === 'h').reduce((s, l) => s + Number(l.cantidad), 0); const reales = costes.filter((x) => x.tipo === 'horas').reduce((s, x) => s + Number(x.cantidad), 0);
  return { ingresos, horas, material, otros, coste, margen: r(ingresos - coste), pct: ingresos > 0 ? Math.round((ingresos - coste) / ingresos * 100) : null, previstas: r(previstas), reales: r(reales), facturado: r(facturas.reduce((s, f) => s + Number(f.base), 0)), incompleta: costes.some((x) => x.coste === null || x.coste === undefined) };
}
/** Lo que ve el cliente de cada línea: nunca el coste. */
export const paraCliente = (l) => ({ tipo: l.tipo, texto: l.texto, cantidad: l.cantidad, unidad: l.unidad, precio: l.precio, iva: l.iva });
export const caducado = (p, hoy) => p.estado === 'enviado' && p.vence < hoy;

// BORRADOR: lo tiene que revisar el abogado. Si cambia el texto, cambiar también la versión.
export const PRESUPUESTO_VERSION = '2027-01-borrador';
export const CONDICIONES_PRESUPUESTO = [
  'El precio es cerrado para lo que dice este presupuesto. Si hay que cambiar algo, te mandamos otro antes de hacerlo.',
  'Al aceptarlo, acordamos contigo los días de trabajo.',
  'La visita que ya has pagado se descuenta del total.',
  'Por ley tienes 14 días desde que lo aceptas para echarte atrás. Si nos pides empezar antes, pagas la parte hecha. Las plantas y materiales encargados a medida para ti no se devuelven.',
  'Te mandamos la factura a esta app y a tu correo.',
];
