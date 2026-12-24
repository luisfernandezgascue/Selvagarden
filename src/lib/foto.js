// Prepara una foto para enviarla a la IA: la reduce en el propio móvil y la pasa a JPEG.
// Vercel rechaza peticiones de más de 4,5 MB, y una foto de móvil sin reducir puede superarlos.

const LADO_MAX = 2000;            // px del lado largo: suficiente para ver manchas y plagas
const MAX_CARACTERES = 3_500_000; // tamaño máximo de la foto ya codificada, con margen bajo los 4,5 MB
const ERROR_FOTO = 'No hemos podido abrir esta foto. Prueba con otra o hazla de nuevo con la cámara.';

function abrir(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(ERROR_FOTO));
    img.src = url;
  });
}

function aJpeg(img, lado, calidad) {
  const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // las imágenes con transparencia quedarían en negro
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const src = canvas.toDataURL('image/jpeg', calidad);
  canvas.width = canvas.height = 0; // libera memoria en iPhone
  return src;
}

/** Devuelve la foto como data URL JPEG, siempre por debajo del límite de envío. */
export async function prepararFoto(file, ladoMax = LADO_MAX, maxCaracteres = MAX_CARACTERES) {
  const url = URL.createObjectURL(file);
  try {
    const img = await abrir(url);
    if (!img.naturalWidth || !img.naturalHeight) throw new Error(ERROR_FOTO);
    let lado = ladoMax;
    let calidad = 0.85;
    let src = aJpeg(img, lado, calidad);
    while (src.length > maxCaracteres && lado > 500) {
      lado = Math.round(lado * 0.75);
      calidad = 0.75;
      src = aJpeg(img, lado, calidad);
    }
    if (!src.startsWith('data:image/jpeg')) throw new Error(ERROR_FOTO);
    return src;
  } finally {
    URL.revokeObjectURL(url);
  }
}
