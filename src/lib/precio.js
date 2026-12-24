const formato = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

/** 24.5 → «24,50 €». Lo que no sea un número se muestra como 0,00 €. */
export const euros = (n) => formato.format(Number(n) || 0);
