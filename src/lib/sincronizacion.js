/** Convierte la respuesta de /api/sync-pos en el texto que ve el administrador. */
export function resumirSincronizacion(data) {
  const hecho = !data.simulacro;
  const lineas = [hecho ? 'Cambios hechos en Square:' : 'Comprobado. No se ha cambiado nada todavía:'];
  let pendientes = 0;

  for (const [clave, nombre] of [['productos', 'Productos'], ['clientes', 'Clientes'], ['descuentos', 'Descuentos']]) {
    const r = data[clave];
    if (!r) continue;
    if (r.error) { lineas.push(`${nombre}: ${r.error}`); continue; }
    const cambios = (r.creados || 0) + (r.actualizados || 0);
    pendientes += cambios;
    lineas.push(`${nombre}: ${r.creados || 0} nuevos, ${r.actualizados || 0} con cambios, ${r.iguales || 0} iguales`);
  }

  const p = data.productos || {};
  for (const d of p.detalle || []) lineas.push(`· ${d}`);
  if (p.desactivados?.length) lineas.push(`Siguen en caja aunque están desactivados: ${p.desactivados.map((d) => d.nombre).join(', ')}`);
  if (p.solo_en_square) lineas.push(`Solo están en Square: ${p.solo_en_square}`);
  for (const a of [...(p.avisos || []), ...(data.clientes?.avisos || []), ...(data.descuentos?.avisos || [])]) lineas.push(`Aviso: ${a}`);
  return { texto: lineas.join('\n'), pendientes };
}
