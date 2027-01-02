# THE STRIP — Tienda online

Tienda de ropa y accesorios completa: catálogo, inventario, carrito, domicilios, pagos (Wompi, Addi, contra entrega, transferencia), descuentos, boletín con cupón de bienvenida, campañas, colecciones, filtros configurables, roles y permisos, y un panel de administración.

```
thestrip-tienda/
├── apps/
│   ├── web/   → Tienda + panel /admin   (Next.js 15, React 19, Tailwind)   → Vercel
│   └── api/   → API REST                (Express, TypeScript, Prisma)       → Render
└── render.yaml                          → Blueprint de Render (API + base de datos)
```

## Base de datos: PostgreSQL

Una tienda necesita transacciones (descontar stock y crear el pedido a la vez), relaciones (productos → variantes → pedidos) y reportes. Eso es justo lo que resuelve PostgreSQL; con MongoDB tendrías que reconstruir todo eso a mano.

- **Render Postgres**: viene en `render.yaml`, misma red que la API (más rápido). El plan *free* se borra a los 30 días: sirve para probar.
- **Neon** (recomendado para empezar gratis sin vencimiento): crea un proyecto, copia la cadena de conexión y úsala como `DATABASE_URL`.

## Funciones

**Tienda**: portada animada · catálogo con filtros (categoría, talla, color, precio, ofertas, filtros propios) y orden · búsqueda en vivo · ficha con variantes y stock · carrito con barra de envío gratis · checkout para invitado o cuenta · seguimiento de pedido · cuenta con direcciones · ventana y formulario de boletín · páginas de campaña y de colección · SEO (metadatos, JSON-LD) · responsive y accesible.

**Panel `/admin`** (cada sección se muestra según los permisos del rol):

| Sección | Qué hace |
|---|---|
| Resumen | Ventas, pedidos, ticket promedio, gráfico diario, más vendidos, stock bajo |
| Ganancias · Meta y simulador · Costos · Gastos | Ganancia real por periodo y por prenda, cuánto vender para una meta, simulación de precios y descuentos (permiso `finance.manage`; los costos nunca salen en la tienda) |
| Productos | Crear/editar, imágenes (subida a Cloudinary o URL), variantes talla/color, precios, etiquetas, atributos, acciones en lote |
| Categorías · Colecciones · Filtros | Colecciones manuales o automáticas por etiqueta; filtros propios (Material, Corte…) |
| Inventario | Stock por variante, ajustes (sumar/fijar), historial completo, alertas de stock bajo |
| Pedidos | Estados, despacho con guía y correo al cliente, confirmar transferencias, cancelar devolviendo stock |
| Cupones · Promociones | Cupones (%, valor fijo, envío gratis, límite de usos, vigencia, por correo) y rebajas automáticas por tienda/categoría/colección |
| Campañas · Banners · Suscriptores | Landing pages con cupón, envío de correo masivo (Resend), cinta/hero editables, exportar CSV |
| Domicilios | Tarifa, tiempo y envío gratis por ciudad/departamento |
| Usuarios · Roles | Permisos granulares por rol; roles personalizados |
| Configuración · Actividad | Datos de la tienda, medios de pago y su monto mínimo/máximo, cupón de bienvenida · registro de auditoría |

**Seguridad**: los precios, descuentos y envío **siempre** se calculan en el servidor; stock descontado de forma atómica (sin sobreventa); webhooks de Wompi con firma verificada y monto validado; cookie de sesión `httpOnly`; rate limiting; permisos verificados en cada ruta del panel; auditoría.

## Probar en tu computador

Requisitos: Node 20+ y un PostgreSQL (Docker o Neon).

```powershell
# 1) Base de datos local con Docker (o usa la URL de Neon)
docker run --name thestrip-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=thestrip -p 5432:5432 -d postgres:16

# 2) API
cd apps/api
copy .env.example .env      # edita DATABASE_URL y JWT_SECRET
npm install
npx prisma migrate deploy
npm run seed                # datos de ejemplo + administrador
npm run dev                 # http://localhost:4000

# 3) Tienda (otra terminal)
cd apps/web
copy .env.example .env.local
npm install
npm run dev                 # http://localhost:3000   · panel: /admin
```

El administrador inicial es `ADMIN_EMAIL` / `ADMIN_PASSWORD` de `apps/api/.env`.

## Publicar

### 1) API + base de datos en Render
1. Sube el proyecto a GitHub.
2. Render → **New → Blueprint** → elige el repositorio (usa `render.yaml`). Completa las variables marcadas `sync: false`:
   `WEB_URL` (la URL de Vercel), `API_URL` (la URL de esta API), `ADMIN_EMAIL`, `ADMIN_PASSWORD` y las llaves de Wompi/Addi/Resend/Cloudinary que ya tengas.
3. Al arrancar, la API aplica las migraciones y crea sola los roles, el administrador y las zonas de domicilio. Para cargar catálogo de ejemplo (opcional) corre `npm run seed` en tu PC apuntando `DATABASE_URL` a la conexión **externa** de la base.
4. Comprueba `https://TU-API.onrender.com/health` → `{"ok":true}`.

> Si usas Neon en lugar de la base de Render, borra el bloque `databases` de `render.yaml` y define `DATABASE_URL` a mano.

### 2) Tienda en Vercel
1. Vercel → **Add New → Project** → mismo repositorio. **Root Directory: `apps/web`**.
2. Variables de entorno: `API_URL` = URL de tu API en Render, `NEXT_PUBLIC_SITE_URL` = dominio de la tienda.
3. Deploy. Luego vuelve a Render y pon la URL final de Vercel en `WEB_URL`.

El navegador solo habla con `tu-tienda.vercel.app/api/…`; Vercel lo reenvía a Render. Por eso la sesión funciona sin problemas de CORS ni cookies de terceros.

### 3) Pagos
**Wompi** (tarjetas, PSE, Nequi, Bancolombia): en `comercios.wompi.co` → Desarrolladores copia llave pública, secreto de integridad y secreto de eventos. En *URL de eventos* pon `https://TU-API.onrender.com/api/payments/wompi/webhook`. Empieza con `WOMPI_ENV=sandbox` y llaves de pruebas; pasa a `production` con las llaves reales.

**Addi**: pide credenciales de aliado (client id/secret) y genera en el portal las credenciales de notificación (`ADDI_CALLBACK_USER` y `ADDI_CALLBACK_PASSWORD`). Empieza en `ADDI_ENV=staging`. Ajusta en *Configuración → Pagos* el monto mínimo/máximo vigente.

**Contra entrega y transferencia**: se activan o desactivan en *Configuración → Pagos*; la transferencia muestra tus datos bancarios al cliente.

### 4) Correos e imágenes
- **Resend** (`RESEND_API_KEY`): confirmaciones de pedido, cupón de bienvenida y campañas. Verifica tu dominio para que `MAIL_FROM` sea tuyo. En desarrollo, sin esta llave, el cupón de bienvenida se muestra en pantalla; en producción **solo se entrega por correo** (así se comprueba que el correo es real), por eso `RESEND_API_KEY` es obligatoria para el boletín.
- **Cloudinary**: subida de imágenes desde el panel. Sin esto puedes pegar URLs.

## Personalizar la marca

- Colores y tipografías: `apps/web/tailwind.config.ts` y `apps/web/src/app/layout.tsx`.
- Logo: componente `Logo` en `apps/web/src/components/ui.tsx` (hoy es un wordmark con tres franjas).
- Textos, WhatsApp, Instagram, envíos y cupón de bienvenida: se editan en el panel, sin tocar código.
- Productos sin foto muestran arte generado con los colores de sus variantes.

## Soporte por WhatsApp

Usa la API oficial de WhatsApp Business (Cloud API de Meta). En el panel → **WhatsApp**:

- **Probar el bot:** simulador que funciona sin conectar nada.
- **Bandeja:** conversaciones, respuestas del equipo y pedidos del cliente.
- **Configurar:** encender el bot, mensajes, horario, preguntas frecuentes y avisos del pedido.
- **Conectar:** estado, pasos en Meta y dirección del webhook.

Variables en Render: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN`.
El bot y los avisos vienen apagados. El bot solo muestra un pedido al celular que hizo la compra,
o a quien da el número de pedido y el correo. Los avisos solo llegan a quien marca la casilla al comprar.

## Antes de vender en serio

- [ ] **Addi**: su documentación técnica es privada para aliados. La integración (`apps/api/src/payments/addi.ts`) sigue el flujo estándar OAuth → solicitud online → redirección → callback, pero **no pude contrastarla con su documentación**. Pruébala en su ambiente *staging* y ajusta nombres de campos/URLs si difieren. Todo lo específico de Addi está en ese archivo.
- [ ] Prueba un pago real de bajo valor con Wompi en producción y confirma que el webhook llega (pedido pasa a *Pagado*).
- [ ] Cambia la contraseña del administrador y crea usuarios con roles limitados para tu equipo.
- [ ] Configura `RESEND_API_KEY` y verifica tu dominio de correo.
- [ ] Revisa términos, política de datos y de cambios (hoy el checkout enlaza texto genérico).
- [ ] Plan de pago en Render (la API *free* se duerme) y backups de la base de datos.
- [ ] Si Vercel no reenvía la IP real, ajusta `TRUST_PROXY` (1 = solo Render, 2 = Vercel + Render).

## Comandos útiles

| Dónde | Comando | Para qué |
|---|---|---|
| `apps/api` | `npm run dev` | API en desarrollo |
| `apps/api` | `npx prisma migrate dev --name cambio` | Crear una migración tras editar `schema.prisma` |
| `apps/api` | `npm run seed` | Cargar datos de ejemplo |
| `apps/web` | `npm run build && npm start` | Probar la tienda como en producción |
