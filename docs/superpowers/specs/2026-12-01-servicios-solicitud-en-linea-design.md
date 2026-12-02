# Servicios: solicitud en línea y órdenes de servicio — diseño

Fecha: 2026-12-01 · Proyecto: StockShop / Refrigeración El Gallo · Estado: **aprobado para construir (2026-12-01: "Ahora sí crea los módulos que hacen falta")**, con el cambio de la sección "Catálogo de servicios y técnicos"

## Catálogo de servicios y técnicos (cambio pedido por el dueño, 2026-12-01)

> "También puede agregar o quitar servicios que están dentro del apartado de servicios. Porque así como solicita piezas puede solicitar servicio. Cae un servicio y, en base a lo que tengan de servicios, se le asigna al técnico."

- Los servicios **no van fijos en el código**: son un **catálogo que el admin administra**, como los productos. Panel → Servicios → Catálogo: agregar, editar, ordenar y **ocultar**. Ocultar es la forma de "quitar": no se borra, porque las órdenes viejas lo referencian.
- Cada servicio tiene: nombre, descripción corta, icono (de una lista fija: mantenimiento, llave, minisplit, lupa, refrigerador, lavadora, rayo, gota), **precio "desde"** opcional (si está vacío, la página dice "Precio después del diagnóstico") y si se ve en la página.
- La página de inicio y `/servicios` leen el catálogo de la API: un servicio nuevo aparece solo y uno oculto desaparece.
- El catálogo empieza con los 4 servicios de la página de inicio: Mantenimiento, Reparación, Instalación de minisplit y Diagnóstico.
- **Técnicos:** en Usuarios, cada técnico tiene marcados **los servicios que atiende**. Al asignar una orden, el panel muestra primero a los técnicos que atienden ese servicio, con cuántas órdenes abiertas tiene cada uno. La asignación la hace la oficina; no es automática. *(Decisión de Claude: así la oficina decide si un técnico está saturado o de descanso.)*
- Esto reemplaza al "tipo de servicio" fijo de la sección 4: `ServiceOrder` apunta al servicio del catálogo (`serviceId`).

## Órdenes creadas en el taller, impresión y folios (cambio pedido por el dueño, 2026-12-01)

> "El usuario admin también puede imprimir las órdenes de servicio y agregarle un folio. Esas órdenes pueden ser canceladas en el momento que pase y esas canceladas también deben registrarse, para que en el corte mensual salga. Voy a imprimir una orden de servicio, me hace falta, le das clic y la puedes imprimir para ser firmada por el cliente."

- **Panel → Servicios → "Nueva orden de servicio"**, para clientes que llegan al taller o llaman. La oficina llena lo que tenga: cliente, teléfono, domicilio, servicio, aparato, falla y técnico. **Todo es opcional excepto el servicio.** Al guardar se asigna el folio siguiente (`OS-000313`) y se abre la impresión.
- **Imprimir la orden (hoja 1)** con el diseño "Orden de servicio — hoja 1": los datos capturados ya escritos y los vacíos como líneas para llenar a mano, con el rótulo del aparato y el comprobante del cliente recortables. Se imprime desde el detalle de **cualquier** orden, también las que llegan en línea. *(El diagrama de daños, hojas 2 y 3, se imprime en el proyecto 2.)*
- **Cliente sin cuenta:** la orden guarda nombre y teléfono propios. Si el teléfono ya es de un cliente registrado, la orden se liga a su cuenta y la ve en "Mis servicios". No se le crea cuenta automáticamente, porque no hay contraseña. *(Decisión de Claude.)*
- **Los folios no se reutilizan ni se borran.** Una orden se puede cancelar en cualquier etapa antes de "Entregado", con motivo obligatorio. Queda registrada la fecha, quién la canceló y el motivo, y se audita.
- **Para el corte mensual:** las órdenes del mes por etapa, **las canceladas con folio, motivo y quién las canceló**, y el rango de folios del mes ("OS-000300 a OS-000342: 43 folios · 40 activos o entregados · 3 cancelados"). Así se ve que no falta ningún número.
- En consecuencia, `ServiceOrder` tiene `customerId` opcional, `contactName` y `contactPhone` propios, `cancelledAt`, `cancelledById` y `origin` (`EN_LINEA` | `TALLER`). Los datos del aparato y del domicilio pueden quedar vacíos en las órdenes de taller.

## Para qué

Hoy el cliente puede escoger refacciones en `/tienda`, pero para un servicio de línea blanca solo puede escribir por WhatsApp. La página de inicio ya presenta los servicios del taller (mantenimiento, reparaciones, instalación de minisplit, diagnóstico; qué se hace con cada aparato; "Así trabajamos"), pero no hay dónde **contratarlos**.

Se crea el **apartado de Servicios**: así como el cliente escoge refacciones en la tienda, aquí escoge el servicio, dice qué aparato es y qué le pasa, dónde y cuándo, y lo solicita. La solicitud se vuelve una **orden de servicio** que la oficina ve en el panel, y el cliente sigue su avance desde **su cuenta**, la misma con la que comprará en la tienda.

El dueño lo pidió con una condición: **"tenemos que dejarla chida"**. Debe verse al nivel de la página de inicio y de los mockups del cliente, no como un formulario genérico.

Este es el **proyecto 1 de 3** del seguimiento de servicios:

1. **Este:** solicitud en línea, cuenta de cliente, órdenes en el panel y "Mis servicios" del cliente. La oficina mueve las etapas.
2. Después: **app del técnico**. "Voy en camino" con tiempo estimado, PIN de 4 dígitos, fotos de evidencia, diagrama de daños y piezas usadas ligadas a la orden.
3. Después: **documentos**. Imprimir la orden (hoja 1), el diagrama (hojas 2 y 3) y el recibo de servicio con los diseños existentes, y avisos automáticos.

## Metas

1. **Página pública `/servicios`**, a la altura de la página de inicio, donde el cliente contrata un servicio en pocos pasos.
2. **Cuenta de cliente con teléfono y contraseña**, que se crea al solicitar el primer servicio. El correo es opcional.
3. **Orden de servicio** con folio `OS-000001`, etapas y la historia de cada cambio, con quién lo hizo y cuándo.
4. **Panel → Servicios:** la oficina ve las solicitudes, asigna técnico, confirma día y horario, mueve las etapas y cancela con motivo.
5. **"Mis servicios" del cliente**, en web y celular: su lista de servicios y el detalle con línea de tiempo (mockups 1 y 2), y la tarjeta del técnico con su vehículo cuando va en camino.
6. Todo queda en la **Auditoría**.

## Fuera de alcance (va en los proyectos 2 y 3 u otro después)

- La app del técnico, el PIN de seguridad, las fotos, el diagrama de daños y las piezas ligadas a la orden (proyecto 2).
- Imprimir la orden y el recibo en PDF, y los avisos automáticos por WhatsApp, SMS o correo (proyecto 3).
- Precios en línea y pago en línea. La página ya promete "te decimos qué tiene y cuánto cuesta antes de repararlo": primero el diagnóstico y luego la cotización.
- Mapa en vivo del técnico (mockup 3B).
- Que el cliente edite "Mis datos", y recuperar la contraseña por mensaje. Si la olvida, la oficina le pone una nueva desde el panel.
- Compras en línea de la tienda. La cuenta queda lista para eso, pero el carrito no cambia.

## Anti-metas

- Que un cliente pueda ver la orden, el teléfono o el domicilio de otro.
- Que una cuenta de cliente entre a cualquier parte del panel o de la API de administración.
- Que una solicitud se pierda sin que nadie se entere: si se guardó, aparece en el panel; si falló, el cliente ve el error y conserva lo que escribió.
- Que llenar la solicitud sea un formulario largo y frío. El objetivo es "chida", no "trámite".
- Que datos reales de clientes (nombres, teléfonos, domicilios) queden en el repositorio, que es público en GitHub. Los ejemplos usan datos ficticios.

## Enfoques considerados

| Enfoque | Qué es | Decisión |
|---|---|---|
| **1. Extender lo que existe** | El usuario `CUSTOMER` (ya existe en la base de datos y nadie lo usa) gana un teléfono; el inicio de sesión acepta teléfono o correo; tablas nuevas de orden y de etapas | **Elegido** (decisión de Claude; el dueño delegó el cómo) |
| 2. Clientes separados de los usuarios | Una tabla de clientes con su propio inicio de sesión | Descartado: el cliente tendría dos cuentas (servicios y tienda) y se duplicaría el inicio de sesión |
| 3. Herramienta externa de citas | Un servicio de citas o un formulario externo | Descartado: no alimenta las órdenes ni el seguimiento |

**Cómo entra el cliente:** con **teléfono y contraseña**. Lo eligió el dueño (2026-12-01): sus clientes ya le dan su teléfono y muchos no usan correo. El código por WhatsApp o SMS se puede agregar después.

## Lo que ya está decidido

### Los servicios (de la página de inicio, tal cual)

| Servicio | Texto |
|---|---|
| Mantenimiento | Limpieza y revisión preventiva para que tu equipo dure más y gaste menos. |
| Reparación | Reparamos refrigeradores, lavadoras, secadoras, estufas y minisplits, con refacciones de nuestro inventario. |
| Instalación de minisplit | Instalamos tu minisplit con tubería, vacío y arranque. Equipo nuevo o el que ya tienes. |
| Diagnóstico | Revisamos tu aparato y te decimos qué tiene y cuánto cuesta antes de repararlo. |

Los aparatos y sus fallas comunes son la lista "Qué hacemos con cada aparato" de `InicioPage.tsx` (`APPLIANCE_SERVICES`). Se mueven a un archivo compartido para que la página de inicio y `/servicios` usen **la misma lista**. Las variantes se toman de la hoja 1 y del diagrama:

- Refrigerador: 1 puerta · 2 puertas · 3 puertas
- Lavadora: 1 tina · 2 tinas
- Secadora · Minisplit · Estufa u horno · Otro (texto libre)

### Etapas (las de los mockups)

`Recibido → Asignado → En camino → En reparación → Listo → Entregado`, más `Cancelado`.

| Etapa | Lo que ve el cliente |
|---|---|
| Recibido | "Recibimos tu solicitud" |
| Asignado | "Técnico: Amador · visita el vie 5 dic, por la mañana" |
| En camino | "Amador va en camino", con la tarjeta del técnico y su vehículo (mockup 3A, **sin PIN** en este proyecto) |
| En reparación | "Estamos reparando tu aparato" |
| Listo | "Tu aparato está listo" |
| Entregado | "Entregado" |
| Cancelado | "Cancelado: \<motivo\>" |

En este proyecto **la oficina** mueve las etapas desde el panel. En el proyecto 2 las moverá el técnico desde su celular; por eso cada cambio se guarda como un evento con quién y cuándo.

## Partes del diseño

### 1. Página `/servicios` (pública)

Lleva el mismo encabezado y pie que la página de inicio. Arriba, una portada corta: "Servicios de línea blanca", con los 4 servicios como tarjetas grandes que se pueden seleccionar. Debajo, la solicitud en pasos, con una barra de avance:

1. **Servicio:** una de las 4 tarjetas. Si se llega desde un botón con el servicio ya elegido, viene marcado.
2. **Aparato y falla:** tipo de aparato con iconos (los de la página de inicio y el diagrama) y su variante. Las fallas comunes de ese aparato salen como **opciones de un toque**, se pueden elegir varias, y hay un campo "Cuéntanos qué le pasa". Marca y modelo son opcionales ("si lo sabes").
3. **Dónde:** calle y número, colonia y referencias para llegar (las de la hoja 1).
4. **Cuándo:** día preferido (de mañana a 14 días) y horario, **Mañana** o **Tarde**. Se aclara que el taller confirma la hora exacta.
5. **Tus datos:** nombre, teléfono (10 dígitos) y contraseña para **crear tu cuenta**, con correo opcional. Si el teléfono ya tiene cuenta: "Ya tienes cuenta, escribe tu contraseña". Si ya inició sesión, este paso no aparece y el domicilio de su última orden viene llenado.
6. **Revisar y enviar:** el resumen de todo y el botón "Solicitar servicio".

**Al enviar:** se muestra la pantalla "¡Listo! Recibimos tu solicitud **OS-000312**", con lo que sigue (los 4 pasos de "Así trabajamos") y los botones "Ver mi servicio" y "Escribirnos por WhatsApp".

**Celular primero:** en el celular cada paso ocupa la pantalla con el botón "Siguiente" abajo. En la computadora, los pasos van a la izquierda y un resumen fijo a la derecha.

**Si algo falla** (sin conexión, error del servidor), lo escrito no se pierde y se ofrece "Reintentar" o enviarlo por WhatsApp.

### 2. Cambios en la página de inicio

- "Ver servicios", "Necesito un servicio" y el menú "Servicios" llevan a `/servicios`. Las tarjetas de servicio llevan a `/servicios` con ese servicio ya elegido.
- El formulario "Solicita tu servicio" se reemplaza por una tarjeta con "Solicitar servicio en línea" (a `/servicios`) y, como alternativa, "Prefiero WhatsApp". *(Decisión de Claude: así no hay dos formularios distintos para lo mismo.)*
- La lista de aparatos y fallas se lee del archivo compartido.

### 3. Cuenta de cliente

- `User` gana `phone` (10 dígitos, único, opcional para el personal). `email` pasa a ser opcional, pero se exige **teléfono o correo**. Los usuarios del personal no cambian.
- **Inicio de sesión:** un solo campo "Teléfono o correo". Si tiene `@` se trata como correo; si no, como teléfono, quitando espacios y guiones. El mensaje de error es el mismo en todos los casos y no revela si la cuenta existe.
- **Páginas:** `/entrar` para clientes ("Entra a tu cuenta") y `/login` sigue siendo la del personal. Las dos usan la misma API. Al entrar, el cliente va a `/cuenta/servicios` y el personal al panel. *(Decisión de Claude.)*
- **Sesión:** 30 días para clientes y 8 horas para el personal, como hoy. *(Decisión de Claude: el cliente no debe volver a escribir su contraseña cada vez que revisa su servicio.)*
- **Registro:** la cuenta se crea **junto con la primera solicitud**, en la misma operación: si algo falla, no queda ni la cuenta ni la orden. Contraseña de al menos 8 caracteres, como la del personal.
- **Límites contra abuso:** el registro y el inicio de sesión llevan el límite de peticiones que ya usa el login. Cada cliente puede tener **máximo 3 servicios abiertos** a la vez.
- **Encabezado:** "Iniciar sesión" lleva a `/entrar`. Con sesión de cliente se muestra su nombre, con un menú "Mis servicios" y "Cerrar sesión".

### 4. Orden de servicio (datos)

**`ServiceOrder`:**
- Folio: `OS-` + el id con 6 dígitos.
- Cliente (`User`), tipo de servicio, tipo de aparato, variante, marca y modelo opcionales.
- Fallas elegidas (lista) y descripción libre.
- Calle y número, colonia y referencias. Se copian a la orden: si el cliente se muda, la orden conserva el domicilio de esa visita.
- Día y horario preferidos; día y horario confirmados por la oficina.
- Técnico asignado (`User` con rol técnico, opcional), etapa actual, motivo de cancelación y nota interna (solo la ve el personal).

**`ServiceOrderEvent`:** orden, etapa, mensaje para el cliente, usuario que lo hizo y fecha. Así se arma la línea de tiempo.

**Rol `TECHNICIAN`:** nuevo, junto con los campos del técnico `vehicle` ("Chevrolet Tornado blanca") y `plates` ("XYZ-123-A"). En este proyecto el técnico **no entra a la app**: la oficina lo da de alta en Usuarios para poder asignarlo. En el proyecto 2 entrará con su usuario.

### 5. Panel → Servicios

- **Lista:** las nuevas ("Recibido") arriba, resaltadas y con contador en el menú. Filtros por etapa, técnico y fecha, y búsqueda por folio, nombre o teléfono.
- **Detalle:** datos del cliente (con botones para llamar y escribir por WhatsApp), aparato, falla, domicilio, fechas y línea de tiempo.
- **Acciones:** asignar técnico y confirmar día y horario (pasa a "Asignado"), avanzar a la siguiente etapa, cancelar con motivo y nota interna.
- **Avisar al cliente:** un botón abre WhatsApp con el mensaje de la etapa ya escrito, por ejemplo "Hola Roberto, tu servicio OS-000312: Amador va en camino". No se envía solo: la oficina lo manda. Los avisos automáticos van en el proyecto 3.
- **Usuarios:** se pueden crear técnicos (con vehículo y placas) y ponerle una contraseña nueva a un cliente que la olvidó.
- **Auditoría:** se registra cada orden creada, cada cambio de etapa, asignación y cancelación.

### 6. "Mis servicios" del cliente (`/cuenta/servicios`)

- **Lista** (mockup 1): cada servicio con su folio, aparato, falla, etapa y fecha.
- **Detalle** (mockup 2): la línea de tiempo de 6 etapas, con la actual marcada como "AHORA", y los datos del servicio. Botones "Llamar al taller" y "WhatsApp".
- En **En camino** se ve la tarjeta del técnico y su vehículo (mockup 3A, sin PIN).
- El cliente puede **cancelar** su solicitud solo mientras está en "Recibido".
- En la computadora: la línea de tiempo a la izquierda y la tarjeta del técnico a la derecha (como pidió el prompt de los mockups). En el celular: una columna.
- La barra de navegación inferior de los mockups (Inicio · Servicios · Tienda · Cuenta) es de la **app** y no entra aquí. La web usa el encabezado del sitio.

### 7. Seguridad

- La API de órdenes del cliente solo devuelve **sus** órdenes. Si pide la de otro, responde 404, igual que si no existiera.
- Hay que **verificar que todas las rutas de administración rechacen a `CUSTOMER` y `TECHNICIAN`**. Hasta hoy solo había personal, así que algunas pudieron confiar en "con sesión basta".
- El teléfono y el domicilio solo los ven el cliente dueño y el personal.

## Aspecto ("chida")

- La misma identidad que la página de inicio: navy y rojo, Barlow y Barlow Condensed, tarjetas con borde, iconos de línea.
- Las pantallas del cliente siguen los mockups de `OneDrive/Pictures/Stockshop/App` (Cliente 1, 2 y 3A), adaptados a web.
- Tarjetas de servicio y aparato grandes, con estado seleccionado claro (borde y check en rojo). Las fallas como "chips" y una barra de avance de los pasos.
- Las reglas de accesibilidad que ya se respetan en el sitio: texto de 12 px o más, botones de 44 a 48 px, foco visible y `label` en cada campo.
- Antes de construir, se muestra al dueño un boceto de `/servicios` (celular y computadora) para que lo apruebe.

## Lo que decide quien construya

- Los nombres exactos de tablas, rutas y componentes, siguiendo el estilo del proyecto.
- Los iconos de los aparatos: reutilizar los de `InicioPage.tsx` y el diagrama, o dibujar unos del mismo estilo.
- Cómo se guarda el avance de la solicitud mientras se llena (en memoria basta; no es necesario guardarlo si se cierra la pestaña).

## Cómo se comprueba

1. Sin cuenta: en `/servicios` se pide "Reparación · Lavadora 1 tina · No centrifuga", con domicilio, día y datos. Se crea la cuenta y la orden `OS-…` en un solo paso, y el cliente cae en su detalle con "Recibido".
2. La orden aparece en Panel → Servicios como nueva. La oficina asigna a un técnico de prueba con su vehículo y confirma el día; el cliente ve "Asignado" con el nombre y el horario.
3. La oficina avanza hasta "Entregado"; el cliente ve cada etapa con fecha y hora, y en "En camino" la tarjeta del técnico.
4. El cliente cierra sesión y vuelve a entrar en `/entrar` con su teléfono.
5. Un segundo cliente no puede abrir la orden del primero (404), y ningún cliente ni técnico entra a `/admin` ni a la API de administración.
6. Un cuarto servicio abierto se rechaza con un mensaje claro.
7. Todo se ve bien en celular (390 px) y en computadora (1360 px), sin desbordes.
8. Las pruebas de la API pasan, y `pnpm --filter web build` y `lint` también.
