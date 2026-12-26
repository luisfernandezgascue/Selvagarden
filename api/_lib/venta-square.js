// De un aviso de cobro de Square a un pedido en Supabase. Sin red propia: recibe los clientes, así se prueba entero.
import crypto from 'node:crypto';

const euros = (m) => (m?.amount || 0) / 100;
const DESCUENTO = { alhambra: '5% descuento', versailles: '10% descuento', babilonia: '15% descuento' };

/** Square firma la dirección del aviso seguida del contenido tal como lo envió. */
export function firmaValida({ contenido, firma, url, clave }) {
  if (!clave || !firma) return false;
  const esperada = Buffer.from(crypto.createHmac('sha256', clave).update(url + contenido).digest('base64'));
  const recibida = Buffer.from(String(firma));
  return esperada.length === recibida.length && crypto.timingSafeEqual(esperada, recibida);
}

/** Líneas del ticket con nuestro código de producto. Si Square no las da, el pedido se guarda con una sola línea. */
async function leerLineas(sq, supabase, pago) {
  try {
    if (!pago.order_id) throw new Error('cobro sin ticket');
    const { order } = await sq('GET', `/orders/${pago.order_id}`);
    const lineas = order?.line_items || [];
    if (!lineas.length) throw new Error('ticket sin líneas');
    const ids = [...new Set(lineas.map((l) => l.catalog_object_id).filter(Boolean))];
    const variaciones = ids.length ? (await sq('POST', '/catalog/batch-retrieve', { object_ids: ids })).objects || [] : [];
    const codigo = new Map(variaciones.map((v) => [v.id, v.item_variation_data?.sku]));
    const codigos = [...new Set([...codigo.values()].filter(Boolean))];
    const { data } = codigos.length ? await supabase.from('products').select('id, sku').in('sku', codigos) : { data: [] };
    const producto = new Map((data || []).map((p) => [p.sku, p.id]));
    return lineas.map((l) => {
      const cantidad = parseFloat(l.quantity) || 1; const sku = codigo.get(l.catalog_object_id) || null;
      return {
        product_id: producto.get(sku) || null, sku, nombre: l.name || 'Producto', cantidad,
        precio_unit: euros(l.base_price_money), precio_final: Math.round((euros(l.total_money) / cantidad) * 100) / 100,
      };
    });
  } catch (e) {
    console.error('[pos-webhook] líneas del ticket:', e.message);
    return [{ product_id: null, nombre: `Venta en tienda${pago.receipt_number ? ` ${pago.receipt_number}` : ''}`, cantidad: 1, precio_unit: euros(pago.total_money), precio_final: euros(pago.total_money) }];
  }
}

/** Guarda el cobro una sola vez. Devuelve qué ha hecho; si algo falla lanza un error y Square vuelve a avisar. */
export async function registrarCobro({ aviso, supabase, sq }) {
  const pago = aviso?.data?.object?.payment;
  if (!pago?.id) return { omitido: 'sin cobro' };
  if (pago.status !== 'COMPLETED') return { omitido: `cobro ${pago.status}` };
  const importe = euros(pago.total_money);
  if (!(importe > 0)) return { omitido: 'importe cero' };

  // Square repite el aviso, y lo manda otra vez con cada devolución: si la venta ya está, solo se mira lo devuelto.
  const { data: ya, error: e1 } = await supabase.from('ordenes').select('id, devuelto').eq('square_payment_id', pago.id).maybeSingle();
  if (e1) throw new Error(`buscar cobro: ${e1.message}`);
  let r = { nuevo: false };
  if (!ya) {
    const { data, error } = await supabase.rpc('registrar_venta_square', {
      pago: pago.id, cliente_square: pago.customer_id || null, lineas: await leerLineas(sq, supabase, pago), importe, cuando: pago.created_at || null,
    });
    if (error) throw new Error(`guardar venta: ${error.message}`);
    r = data;
    if (r.nuevo) await ponerNota(sq, pago.customer_id, r);
  }
  if (euros(pago.refunded_money) > 0 || Number(ya?.devuelto) > 0) r = { ...r, devolucion: await registrarDevolucion({ pago, supabase, sq }) };
  return r;
}

/** Los avisos pueden llegar desordenados: lo devuelto se pregunta a Square en el momento. */
async function registrarDevolucion({ pago, supabase, sq }) {
  const { payment } = await sq('GET', `/payments/${pago.id}`);
  if (!payment) throw new Error('devolución: Square no da el cobro');
  const { data: d, error } = await supabase.rpc('anotar_devolucion_square', { pago: pago.id, total_devuelto: euros(payment.refunded_money) });
  if (error) throw new Error(`guardar devolución: ${error.message}`);
  if (d.cambia) await ponerNota(sq, pago.customer_id, d);
  return d.cambia;
}

/** El nivel, a la vista en la ficha del cliente en la caja. */
async function ponerNota(sq, cliente, { nivel, socio }) {
  if (!cliente || !nivel) return;
  const note = [nivel.toUpperCase(), DESCUENTO[nivel] || 'Sin descuento', socio].filter(Boolean).join(' · ');
  await sq('PUT', `/customers/${cliente}`, { note }).catch((e) => console.error('[pos-webhook] nota del cliente:', e.message));
}
