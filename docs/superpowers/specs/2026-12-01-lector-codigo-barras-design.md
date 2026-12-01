# Lector de código de barras para el inventario — diseño y plan

Fecha: 2026-12-01 · Estado: **aprobado por el usuario en el chat** ("Agreguémoslo"), sobre la propuesta de recepción por lector, salidas, búsqueda y etiquetas.

## Para qué

Cargar y sacar refacciones escaneando, sin teclear. Un lector USB o Bluetooth funciona como un teclado: escribe el código y presiona Enter. La app no necesita drivers.

## Qué se construye

1. **Código de barras del producto.**
   - Campo opcional `barcode`, único, para el código de fábrica (EAN/UPC u otro). Es distinto del SKU.
   - Se puede escanear directo en el formulario del producto.
   - El buscador del inventario también encuentra por código de barras.
2. **Buscar por código.**
   - `GET /admin/products/lookup?code=X` encuentra el producto por `barcode`, o por SKU sin importar mayúsculas.
   - Si no hay ninguno, responde 404 `No hay ningún producto con el código X`.
3. **Recepción y salida con lector** (`/admin/inventario/escanear`).
   - Un campo que siempre tiene el foco. Cada escaneo suma 1 pieza a una lista y la cantidad se puede editar.
   - Hay dos modos:
     - **Entrada**: Compra o Devolución.
     - **Salida**: Uso en reparación, Venta o Merma.
   - Al final se elige el motivo, se escribe la nota (obligatoria según el motivo, igual que en un movimiento normal) y "Registrar".
   - **Todo o nada.** `POST /admin/movements/batch` guarda todos los movimientos en una sola transacción, con las mismas reglas de siempre: bloqueo de fila, nunca negativo y auditoría por pieza. Si alguna salida no alcanza, responde 409 `Solo hay N piezas de <producto>` y no se registra nada.
   - **Código desconocido:** se avisa "No encontré el código X", con dos opciones:
     - **Asignarlo a un producto**: un buscador; al elegir, se guarda como su `barcode`, y queda en la auditoría como edición del producto.
     - **Dar de alta un producto nuevo**: abre el formulario con el código ya puesto.
4. **Etiquetas** (`/admin/inventario/etiquetas`).
   - Para las piezas sin código de fábrica.
   - Se escribe cuántas etiquetas de cada producto y se imprime una hoja con nombre, SKU, precio y **código de barras Code 128** del código de fábrica (o del SKU, si no tiene).
   - El código se dibuja en la API con `bwip-js`, una librería probada y sin dependencias nativas: `GET /admin/products/:id/barcode.svg`.

## Reglas y decisiones

- El `barcode` acepta letras, números y los símbolos `- . / + _`, hasta 64 caracteres. Se guarda sin espacios.
- Un código repetido entre productos responde 409, con el mensaje del filtro de Prisma.
- Admin y superusuario pueden usar todo esto.
- Fuera de alcance: escanear con la cámara del celular, y códigos QR con más datos. Quedan para después.

## Aviso para la instalación

Algunos lectores vienen configurados para teclado en inglés de Estados Unidos. Con Windows en español, el `-` del SKU puede salir como `'` u otro signo. Si pasa, se configura el lector con el código de "teclado español / Latinoamérica" que trae su manual. La app además ignora los espacios al inicio y al final.

## Plan

1. Prisma: `barcode`. DTOs. La búsqueda incluye `barcode`. `lookup`. Pruebas: encontrar por código de barras, por SKU sin importar mayúsculas, y 404.
2. Movimientos: `registerInTx` reutilizable, más `batch` en una transacción. Pruebas: todo o nada, 409 con el nombre del producto, una auditoría por renglón.
3. `barcode.svg` con `bwip-js`. Prueba: responde un SVG.
4. Web: el campo en el formulario, la página **Escanear** (entrada y salida), código desconocido (asignar o dar de alta), la página **Etiquetas**, y los botones en Inventario y en el producto.
5. Verificación en el navegador, simulando el lector (escribir el código y Enter). Etiquetas listas para imprimir.
