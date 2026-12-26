// Número de WhatsApp de la tienda, con prefijo y sin espacios (por ejemplo 34600000000).
// Mientras esté vacío, los botones de WhatsApp no se muestran.
export const WHATSAPP = '';

export const enlaceWhatsApp = (texto) => (WHATSAPP ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}` : null);

// La web de la tienda. Cambiarla aquí cuando haya dominio propio.
export const TIENDA_ONLINE = 'https://3vhr9z-ni.myshopify.com';
