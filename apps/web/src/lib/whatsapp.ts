/** Enlace a WhatsApp de la tienda. Devuelve undefined si sigue el número de ejemplo, para no mandar clientes a un desconocido. */
export function whatsappLink(number: string | undefined, text?: string) {
  let d = number?.replace(/\D/g, '') ?? '';
  if (d.length === 10 && d.startsWith('3')) d = `57${d}`;
  if (d.length < 11 || /0{6,}/.test(d)) return undefined;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
