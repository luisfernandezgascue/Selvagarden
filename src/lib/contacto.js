// Número de WhatsApp de la tienda, con prefijo y sin espacios (por ejemplo 34600000000).
// Mientras esté vacío, los botones de WhatsApp no se muestran.
export const WHATSAPP = '';

export const enlaceWhatsApp = (texto) => (WHATSAPP ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}` : null);
