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
}
