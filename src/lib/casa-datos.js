// «Casa compartida»: lo que no necesita conexión. El código, los mensajes y el reparto de plantas.
const LETRAS = /[^A-HJ-NP-Z2-9]/g; // sin O, 0, I ni 1, que se confunden
export const limpiarCodigo = (t) => String(t || '').toUpperCase().replace(LETRAS, '').slice(0, 6);
export const codigoBonito = (c) => (c?.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c || '');
export const codigoCompleto = (c) => limpiarCodigo(c).length === 6;

// El código va detrás de la almohadilla: así no llega a ningún servidor ni queda en registros.
export const enlaceDeCasa = (codigo, origen) => `${origen}/#casa=${codigo}`;
export const codigoDelEnlace = (hash) => { const c = limpiarCodigo(/^#casa=([^&]*)/.exec(hash || '')?.[1]); return c.length === 6 ? c : null; };
export const mensajeInvitacion = (codigo, origen) => `Te invito a cuidar conmigo las plantas de casa en Selva Garden.\n\nEntra aquí: ${enlaceDeCasa(codigo, origen)}\n\nSi te pide el código, es ${codigoBonito(codigo)}. Vale 48 horas y para una persona.`;

export const FALLOS_CASA = {
  codigo: 'Ese código no vale o ha caducado.', intentos: 'Has probado muchas veces. Vuelve a intentarlo dentro de una hora.', propia: 'Ese código es de tu propia casa. Mándaselo a la otra persona.',
  ya_compartes: 'Ya compartes casa con alguien. Para entrar en otra, primero sal de la tuya.', llena: 'En una casa caben seis personas, contando las invitaciones sin usar.', dueno: 'Eso solo lo puede hacer quien creó la casa.',
  solo: 'Ahora mismo no compartes casa con nadie.', planta: 'Una de las dos plantas ya no está en la lista.', cuenta: 'Entra con tu cuenta.',
};

export const compartida = (casa) => (casa?.miembros?.length || 0) > 1;
export const nombreEnCasa = (casa, id) => (id && casa?.miembros?.find((m) => m.id === id)?.nombre) || null;
/** «Luis», «Luis y Gaby», «Luis, Gaby y Ana» */
export const listaNombres = (n) => (n.length < 2 ? n[0] || '' : `${n.slice(0, -1).join(', ')} y ${n.at(-1)}`);

const HIZO = { riego: 'la regó', humeda: 'miró la tierra: aún húmeda', abono: 'la abonó', maceta: 'le cambió la maceta', frio: 'la protegió del frío', mirada: 'miró cómo está' };
const ORDEN = Object.keys(HIZO);
/** Lo más importante que otra persona ha hecho hoy con una planta: «Gaby la regó hoy». Null si nadie más ha hecho nada. */
export function hechoPorOtro(hechos, plantaId, casa, yo) {
  const suyos = (hechos || []).filter((h) => h.planta_id === plantaId && h.customer_id !== yo && HIZO[h.que] && !(h.que === 'maceta' && h.respuesta === 'no hace falta'));
  const h = suyos.sort((a, b) => ORDEN.indexOf(a.que) - ORDEN.indexOf(b.que))[0];
  return h ? `${nombreEnCasa(casa, h.customer_id) || 'Alguien'} ${h.que === 'humeda' ? 'miró hoy la tierra: aún húmeda' : `${HIZO[h.que]} hoy`}` : null;
}
/** Cuando dos contestan a la vez: qué ha hecho la otra persona. */
export function seAdelanto(hecho, casa, yo) {
  const quien = hecho && hecho.customer_id !== yo && nombreEnCasa(casa, hecho.customer_id);
  if (!quien) return 'Esta planta ha cambiado mientras la mirabas. Ya la tienes al día.';
  return `${quien} se te ha adelantado: ${{ riego: 'ya la ha regado', humeda: 'ya ha mirado la tierra y sigue húmeda', abono: 'ya la ha abonado', maceta: 'ya ha mirado la maceta', frio: 'ya la ha protegido', mirada: 'ya ha dicho cómo está', baja: 'la ha quitado de la lista' }[hecho.que] || 'ha cambiado algo en esta planta'}.`;
}

/** Plantas de la misma especie puestas por personas distintas: puede que sean la misma. Cada una sale una vez como mucho. */
export function posiblesRepetidas(plantas, yo) {
  const usadas = new Set(); const parejas = [];
  for (const mia of plantas.filter((p) => p.customer_id === yo && p.especie)) {
    const suya = plantas.find((p) => p.customer_id !== yo && p.especie === mia.especie && !usadas.has(p.id));
    if (suya) { usadas.add(suya.id); parejas.push([mia, suya]); }
  }
  return parejas;
}
/** Al salir, cada uno se lleva las plantas que añadió. */
export const repartoAlSalir = (plantas, yo) => ({ conmigo: plantas.filter((p) => p.customer_id === yo), seQuedan: plantas.filter((p) => p.customer_id !== yo) });

// ─── La invitación que llega en un enlace se guarda hasta tener cuenta: crearla puede abrir otra página ───
const CLAVE = 'selva_casa_invitacion'; const DOS_DIAS = 48 * 3600e3;
export function guardarInvitacion(almacen, hash, ahora = Date.now()) {
  const codigo = codigoDelEnlace(hash); if (!codigo) return false;
  try { almacen.setItem(CLAVE, JSON.stringify({ codigo, hasta: ahora + DOS_DIAS })); } catch { /* modo privado: queda el código a mano */ }
  return true;
}
export function verInvitacion(almacen, ahora = Date.now()) {
  try { const g = JSON.parse(almacen.getItem(CLAVE)); return g?.hasta > ahora && codigoCompleto(g.codigo) ? g.codigo : null; } catch { return null; }
}
export function olvidarInvitacion(almacen) { try { almacen.removeItem(CLAVE); } catch { /* nada que olvidar */ } }
