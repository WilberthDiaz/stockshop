// Datos del negocio: un solo lugar para cambiarlos (encabezado, banner y pie de página).
const whatsappNumber = '529231276032'

// Enlace de WhatsApp con el mensaje ya escrito
export function whatsappLink(text: string) {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`
}

export const business = {
  name: 'Refrigeración El Gallo',
  phone: '(923) 23-00-66',
  phoneHref: 'tel:+529232300066',
  tollFree: '01-800-821-72-54',
  tollFreeHref: 'tel:018008217254',
  whatsapp: '923 127 6032',
  whatsappHref: `https://wa.me/${whatsappNumber}`,
  quoteHref: `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    'Hola, quisiera pedir una cotización.',
  )}`,
  email: 'willdiaz40@gmail.com',
  address: ['Flores Magon #345', 'Col. Centro, C.P. 96600'],
  // Pendientes que da el dueño. Mientras estén vacíos, la página de inicio
  // simplemente no los muestra (nada de textos de relleno para el público).
  hours: '', // ej. 'Lun a Sáb 9:00–19:00'
  about: '', // párrafo de presentación en "Nosotros"
  aboutPhoto: '', // ej. '/taller.jpg' (poner el archivo en apps/web/public)
  // BORRADOR: confirmar o reescribir con el dueño antes de publicar.
  mission:
    'Mantener funcionando los aparatos de tu casa y tu negocio con reparaciones honestas, refacciones de calidad y atención puntual, a domicilio y en taller.',
  vision:
    'Ser el taller de línea blanca y refrigeración de mayor confianza de la región, reconocido por cumplir lo que promete y por darle seguimiento claro a cada servicio.',
  mapEmbedUrl: '', // "Compartir > Insertar un mapa" de Google Maps (solo la URL src)
  mapsHref: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    'Flores Magon 345, Col. Centro, 96600',
  )}`,
}
