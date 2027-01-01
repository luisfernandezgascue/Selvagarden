// Sube una foto del servicio a la carpeta privada, directamente desde el móvil. Al reducirla se pierde la ubicación que guarda la cámara.
import { supabase } from './supabase';
import { prepararFoto } from './foto';
import { pedirServicio } from './servicios-datos';

export async function subirFoto(id, fase, archivo) {
  const src = await prepararFoto(archivo, 1600, 1_900_000); const datos = await (await fetch(src)).blob();
  const { foto, ruta, permiso } = await pedirServicio('foto_pedir', { id, fase });
  const { error } = await supabase.storage.from('servicios').uploadToSignedUrl(ruta, permiso, datos, { contentType: 'image/jpeg' }); if (error) { console.error('[fotos servicio]', error.message); throw new Error('La foto no se ha subido. Comprueba la cobertura y prueba otra vez.'); }
  await pedirServicio('foto_lista', { id, foto });
}
