# Página de inicio (presentación de la empresa) — diseño

Fecha: 2026-12-01 · Estado: diseño aprobado en el lienzo, falta implementarlo en `apps/web`.

## Qué se pide

Una página de presentación de Refrigeración El Gallo que sea la puerta de entrada del sitio: desde ella se visita la **tienda en línea** y se conocen los **servicios** del taller. Hoy la ruta `/` es el catálogo de la tienda; la tienda pasa a vivir en `/tienda` y `/` será esta página.

## Referencias visuales (en esta carpeta)

- `inicio-escritorio.png` y `inicio-movil.png`: cómo debe verse.
- `Inicio.dc.html` e `InicioMovil.dc.html`: el marcado y los estilos de origen (estilos en línea; no se abren solos, usan un `support.js` del lienzo). Sirven para copiar textos, medidas e iconos SVG. **No** copiar los estilos en línea: pasarlos a CSS del proyecto con los tokens de `styles/tokens.css` (`--navy`, `--red`, `--paper`, `--line`, `--font-display`, etc.).
- Inspiración: reacsa.mx (tienda y sucursales) y airezmg.com (servicios, cotiza por WhatsApp).

## Rutas

| Ruta | Antes | Ahora |
|---|---|---|
| `/` | CatalogPage (tienda) | **InicioPage** (nueva) |
| `/tienda` | no existía | CatalogPage |
| `/productos/:slug`, `/carrito` | igual | igual |

Hay que revisar todos los enlaces que apuntan a `/` esperando la tienda (logo del encabezado, "seguir comprando" en el carrito, `NotFoundPage`, migas de pan de `ProductPage`, `Hero`, `CategoryTiles`, `SessionLinks`, `SiteFooter`) y decidir uno por uno si van a `/` (inicio) o a `/tienda`. Los filtros por categoría o búsqueda que hoy cuelgan de `/` pasan a `/tienda`.

## Secciones (en orden)

1. **Franja superior** azul: dirección y horario a la izquierda; WhatsApp y teléfono a la derecha.
2. **Encabezado**: logo + "Refrigeración El Gallo"; menú Inicio · Servicios · Tienda en línea · Nosotros · Contacto (anclas `#servicios`, `#nosotros`, `#contacto`; "Tienda en línea" va a `/tienda`); botón rojo "Ir a la tienda". En móvil, menú hamburguesa y acceso al carrito.
3. **Portada** (fondo `--navy`): etiqueta "Taller y refaccionaria", título "Tu refrigeración y línea blanca, en buenas manos", párrafo, botones "Ver servicios" (rojo) y "Visitar la tienda en línea" (contorno blanco), dos checks. A la derecha, círculo con el gallo (lugar de la foto del taller).
4. **Dos accesos grandes**: "Necesito un servicio" (→ `#servicios`) y "Quiero comprar refacciones" (→ `/tienda`).
5. **Servicios** `#servicios`: tarjetas Mantenimiento, Compostura, Instalación de minisplit y Diagnóstico; debajo la franja "Atendemos": refrigeradores de 1, 2 y 3 puertas, lavadoras de 1 y 2 tinas, secadoras, minisplits y estufas.
6. **Así trabajamos** (fondo `--navy`): 1 Nos cuentas la falla · 2 Orden de servicio · 3 Reparación · 4 Entrega y recibo.
7. **Tienda en línea**: 5 categorías (reusar `CategoryTiles`) y 4 productos destacados (reusar `ProductCard` con datos reales de la API), botón "Ver todo el catálogo →" a `/tienda`.
8. **Nosotros** `#nosotros`: foto, texto y tres puntos (inventario propio, todo por escrito, trato directo).
9. **Contacto** `#contacto`: datos, mapa y formulario "Solicita tu servicio" (nombre, teléfono o WhatsApp, aparato, falla).
10. **Pie**: reusar `SiteFooter`.

## Datos reales del negocio

- WhatsApp 923 127 6032 · Tel. (923) 23-00-66 · 01-800-821-72-54
- willdiaz40@gmail.com
- Flores Magón #345, Col. Centro, C.P. 96600
- Nunca mostrar el nombre personal del dueño.

## Pendientes que el dueño debe dar (dejar como configuración, no inventar)

- Horario de atención, texto de "Nosotros", foto del taller/local, mapa de ubicación.
- No poner testimonios ni logos de marcas hasta que haya reseñas y permisos reales.
- Poner estos valores en `lib/business.ts` (ya existe) para no repetirlos en cada componente.

## Formulario de contacto

El diseño solo muestra el formulario. Para esta primera versión: al enviar, abrir WhatsApp (`https://wa.me/529231276032?text=...`) con los datos del formulario ya escritos en el mensaje. Guardar la solicitud en la API (para crear la orden de servicio) queda como una segunda etapa y se discute aparte.

## Reglas de diseño que ya se respetan

Texto de al menos 12 px; gris no más claro que `#767676` (usar `--ink-soft` `#4a4f6b` para texto secundario); botones y enlaces táctiles de 44–48 px mínimo; foco visible con `--focus`; una sola `h1` por página; imágenes decorativas con `alt=""`; formulario con `label` en cada campo.

## Criterios de aceptación

- `/` muestra la página de inicio; `/tienda` muestra el catálogo; ningún enlace existente queda roto.
- Se ve como las capturas en escritorio (1360) y en móvil (390), sin desborde horizontal.
- Los 4 productos destacados vienen de la API y respetan "Agotado / Pocas piezas".
- `pnpm --filter web build` y `pnpm --filter web lint` pasan.
