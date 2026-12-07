# NovaSeguros — Sitio Web Corporativo

Landing page de **NovaSeguros**, construida con Next.js 16, React 19 y Tailwind CSS 4. La integración preparada utiliza Cloudflare Workers, Azure Functions, Azure SQL y el intake actual de NovaFlow.

> **Antes de publicar:** hay que aprovisionar y configurar los recursos, secretos, alertas y controles descritos abajo y verificar el recorrido real. Sin el backend configurado el sitio no confirma solicitudes.

La política vigente es `2026-12-06`. Las versiones están archivadas en `/privacidad/2026-05` y `/privacidad/2026-12-06`; al actualizarla, conservar las versiones anteriores y asignar un identificador nuevo.

Si el resultado de un envío es incierto, el reintento conserva el contenido original. Se puede iniciar otra solicitud tras advertir que podría duplicar la anterior.

---

## Tabla de Contenidos

1. [Stack tecnológico](#1-stack-tecnológico)
2. [Estructura del proyecto](#2-estructura-del-proyecto)
3. [Configuración inicial](#3-configuración-inicial)
4. [Variables de entorno](#4-variables-de-entorno)
5. [Comandos disponibles](#5-comandos-disponibles)
6. [Componentes](#6-componentes)
7. [Internacionalización (i18n)](#7-internacionalización-i18n)
8. [Integración NovaFlow](#8-integración-novaflow)
9. [API Route — `/api/leads`](#9-api-route--apileads)
10. [SEO y Metadatos](#10-seo-y-metadatos)
11. [Animaciones (Reveal)](#11-animaciones-reveal)
12. [Despliegue](#12-despliegue)

---

## 1. Stack tecnológico

| Categoría | Tecnología | Versión |
|---|---|---|
| Framework | Next.js (App Router) | 16.5.0 |
| UI | React | 19.2.4 |
| Estilos | Tailwind CSS | 4 |
| Animaciones | Framer Motion | 12 |
| Iconos | Lucide React | 1.16 |
| Tipografía | Cormorant Garamond + DM Sans | Google Fonts |
| Lenguaje | TypeScript | 5 |
| Linting | ESLint | 9 |

---

## 2. Estructura del proyecto

```
novaseguros/
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout, metadatos, JSON-LD, fuentes
│   │   ├── page.tsx                # Página principal (composición de secciones)
│   │   ├── globals.css             # Variables CSS, tokens de diseño, utilidades
│   │   ├── opengraph-image.tsx     # OG image dinámica (1200×630 px)
│   │   └── api/
│   │       └── leads/
│   │           └── route.ts        # API Route: reserva y envío a Azure Functions
│   ├── components/
│   │   ├── Navbar.tsx              # Navegación con scroll-spy y menú móvil
│   │   ├── Hero.tsx                # Propuesta de asesoría y contacto
│   │   ├── Services.tsx            # Catálogo de seguros (personal + empresarial)
│   │   ├── WhyUs.tsx               # Tabla comparativa + 6 pilares
│   │   ├── HowItWorks.tsx          # 3 pasos + stats
│   │   ├── Membership.tsx          # Membresía Elite
│   │   ├── Testimonials.tsx        # Reseñas de clientes
│   │   ├── FAQ.tsx                 # Preguntas frecuentes con acordeón
│   │   ├── QuoteForm.tsx           # Formulario de cotización (envía lead)
│   │   ├── ChatBot.tsx             # Asistente Nova (flujo conversacional)
│   │   ├── Footer.tsx              # Footer con links y redes sociales
│   │   ├── Reveal.tsx              # HOC de animación al scroll
│   │   └── LangHtmlSync.tsx        # Sincroniza <html lang> con el idioma activo
│   └── lib/
│       └── i18n.tsx                # Context + hook useLang, traducciones ES/EN
├── azure-leads/                    # Azure Functions y esquema Azure SQL
├── public/                         # Logos, imágenes estáticas
├── next.config.ts
├── tsconfig.json
├── tailwind.config (inline en globals.css)
└── package.json
```

---

## 3. Configuración inicial

### Requisitos

- Node.js **22** recomendado
- npm **9+**

### Instalación

```bash
# Clonar el repositorio y entrar a la carpeta
cd novaseguros

# Instalar dependencias
npm install
npm install --prefix azure-leads

# Crear .env.local solo si se cuenta con un backend de pruebas configurado

# Levantar servidor de desarrollo
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en el navegador.

---

## 4. Variables de entorno

Salvo `NEXT_PUBLIC_SITE_URL`, estas configuraciones son secretas y no deben incluirse en el navegador, repositorio ni chat:

| Componente | Variable | Descripción |
|---|---|---|
| Worker | `NEXT_PUBLIC_SITE_URL` | Origen HTTPS público exacto del sitio. |
| Worker | `LEAD_RESERVATION_SECRET` | Clave aleatoria de al menos 32 caracteres para firmar las reservas. |
| Worker | `LEAD_RESERVATION_PREVIOUS_SECRET` | Clave anterior opcional durante una rotación, para aceptar reintentos pendientes. |
| Worker y Function | `LEAD_INGEST_SECRET` | Mismo secreto aleatorio de al menos 32 caracteres para autenticar la recepción. |
| Worker | `LEAD_INGEST_URL` | URL HTTPS real de la Function terminada en `/api/intake`. |
| Function | `AZURE_SQL_SERVER`, `AZURE_SQL_DATABASE`, `AZURE_SQL_USER`, `AZURE_SQL_PASSWORD` | Conexión a Azure SQL; TLS y validación del certificado están habilitados. |
| Function | `NOVAFLOW_INTAKE_URL` | URL HTTPS real terminada en `/api/leads/intake`. |
| Function | `NOVAFLOW_API_KEY` | Credencial de intake del tenant correspondiente. |
| Function | `AzureWebJobsStorage`, `FUNCTIONS_WORKER_RUNTIME` | Configuración requerida por Azure Functions para el runtime Node y el timer. |

Usa secretos de Cloudflare y almacenamiento seguro de Azure, con acceso mínimo y rotación. La integración anterior y sus variables `MINDFLOW_*`, `LEAD_WEBHOOK_URL`, Resend y Twilio ya no reciben estos leads.

---

## 5. Comandos disponibles

```bash
npm run dev      # Servidor de desarrollo con hot reload (http://localhost:3000)
npm run build    # Build de producción con webpack y PWA
npm run cf:build # Construye el Worker de Cloudflare
npm run cf:preview # Vista local tras cf:build
npm run cf:deploy # Despliega un Worker previamente construido
npm run start    # Sirve el build de producción (requiere build previo)
npm run lint     # Análisis de ESLint
npx tsc --noEmit # Verificación de tipos sin emitir archivos
node --test tests\leads.test.mjs # Pruebas de entrega de leads
```

Para probar el esquema y los leases con SQL Server Express local en Windows, ejecuta `$env:NOVASEGUROS_LOCAL_SQL_TEST='1'; node --test tests\sql-integration.test.mjs`. La prueba usa una tabla temporal y una transacción revertida; `-C` solo confía en el certificado de esa instancia local, no modifica la configuración TLS de producción. Esta prueba no sustituye la validación en Azure SQL.

---

## 6. Componentes

### `Navbar`
Barra de navegación fija con:
- **Scroll-spy** via `IntersectionObserver`: resalta el enlace de la sección visible en la franja central del viewport.
- Menú hamburguesa para móvil con `aria-expanded`.
- Botón de cambio de idioma (ES ↔ EN).
- Acceso a la solicitud de asesoría.

### `Hero`
Sección principal con:
- Propuesta de asesoría personalizada y acceso al formulario o WhatsApp.

### `Services`
Grid de tarjetas de seguros con panel de cobertura expandible. Separado en dos tabs: **Personal** y **Empresarial**.

### `WhyUs`
Tabla comparativa (NovaSeguros vs. competencia) + 6 tarjetas de pilares de valor.

### `HowItWorks`
Tres pasos: compartir necesidades, comparar opciones y recibir acompañamiento.

### `Membership`
Sección de membresía Elite con precios y beneficios. Su CTA abre el formulario con el interés y el plan seleccionado; las condiciones de pago, exclusiones y cancelación deben confirmarse con el asesor.

### `Testimonials`
Carrusel de reseñas de clientes con calificación de estrellas.

### `FAQ`
Acordeón de preguntas frecuentes. Contiene CTA de WhatsApp al final.

### `QuoteForm`
Formulario de asesoría con nombre, correo, segmento, contacto preferido, datos condicionales, consentimiento y mensaje. Al enviar:
1. Obtiene una reserva firmada y llama a `POST /api/leads`.
2. Solo muestra éxito si Azure confirma la persistencia; ante un error conserva los datos originales y ofrece reintento o WhatsApp.
3. La consulta de Elite conserva el plan elegido y lo identifica en el lead.

### `ChatBot`
Asistente conversacional **Nova** con flujo guiado:

```
Bienvenida
  ├── FAQ → lista de preguntas → respuesta → contactar asesor
  └── Cotizar
        ├── Tipo de seguro
        ├── Nombre
        ├── Correo
        ├── Segmento y empresa cuando corresponda
        ├── Medio de contacto y teléfono cuando corresponda
        ├── Aceptación de la política
        └── Confirmación + calificación con estrellas
```

Al completar el flujo llama a `POST /api/leads`. Si falla, conserva los datos originales y permite reintentar o contactar por WhatsApp.

### `Reveal`
Componente HOC que aplica una animación **fade + slide** al entrar al viewport. Se dispara una sola vez.

```tsx
<Reveal direction="up" delay={120} threshold={0.12}>
  <MiComponente />
</Reveal>
```

| Prop | Tipo | Default | Descripción |
|---|---|---|---|
| `direction` | `"up" \| "down" \| "left" \| "right" \| "none"` | `"up"` | Dirección del slide de entrada |
| `delay` | `number` | `0` | Delay en ms (para efectos escalonados en grids) |
| `threshold` | `number` | `0.12` | Fracción del elemento visible antes de disparar |

### `LangHtmlSync`
Componente cliente sin render visual. Sincroniza el atributo `lang` del `<html>` raíz cuando el usuario cambia el idioma. Necesario para lectores de pantalla y motores de búsqueda.

---

## 7. Internacionalización (i18n)

El sistema de i18n es propio, sin dependencias externas. Vive en `src/lib/i18n.tsx`.

### Uso en componentes

```tsx
import { useLang } from "@/lib/i18n";

export default function MiComponente() {
  const { t, lang, setLang } = useLang();

  return (
    <>
      <h1>{t.hero.headline}</h1>
      <button onClick={() => setLang(lang === "es" ? "en" : "es")}>
        {t.nav.lang}
      </button>
    </>
  );
}
```

### Agregar una clave de traducción

1. Abre `src/lib/i18n.tsx`.
2. Agrega la clave en el objeto `es` con su texto en español.
3. Agrega la misma clave en el objeto `en` con su texto en inglés.
4. TypeScript inferirá el tipo automáticamente.

```tsx
// Ejemplo: agregar t.footer.legal
es: {
  footer: {
    legal: "Todos los derechos reservados",
  }
},
en: {
  footer: {
    legal: "All rights reserved",
  }
}
```

---

## 8. Integración NovaFlow

Formulario o chatbot → Worker → Function autenticada → Azure SQL → timer de Function → NovaFlow.
La Function responde `202` solo tras guardar el cuerpo en SQL; eso confirma recepción durable, no lectura por un asesor ni entrega inmediata al CRM.

El servidor genera un UUID y la fecha UTC al confirmar el consentimiento. El navegador guarda la solicitud firmada antes del primer envío y reutiliza exactamente el identificador, consentimiento y cuerpo al reintentar. Las reservas vencen a los 730 días, antes de la purga de la cola, para no reenviar automáticamente un identificador cuyo registro idempotente ya pudiera haberse eliminado. Azure SQL impide insertar el mismo UUID con otro cuerpo. El timer reclama cada registro mediante un lease y envía el cuerpo guardado con `X-Api-Key` e `Idempotency-Key` igual a `externalSubmissionId`.

Solo `201` de NovaFlow marca el registro como entregado. Los errores temporales y `429` se reintentan con espera exponencial respetando `Retry-After`; tras 12 intentos o una espera solicitada superior a siete días pasan a revisión. `400`, `409` y otras respuestas no temporales pasan directamente a revisión, sin reintento automático. El vencimiento del lease permite recuperar trabajo interrumpido; no garantiza ejecución exactamente una vez, por lo que la idempotencia de NovaFlow es imprescindible.

Se envían los campos estrictos del contrato; `source` identifica `novaseguros-form` o `novaseguros-chatbot` y la selección Elite se representa en `serviceInterest` y `plan`. No se crea un contacto mediante el contrato antiguo.

---

## 9. API Route — `/api/leads`

`GET /api/leads` genera una reserva firmada no cacheable. `POST /api/leads` valida el cuerpo y la firma y envía a la Function; responde `202` únicamente cuando Azure confirma la persistencia, `409` ante un conflicto idempotente y `503` si no puede confirmar la recepción. Los datos no se registran en logs.

La limitación en memoria del Worker es orientativa y no es global entre instancias: configura además reglas de rate limiting en Cloudflare y protege el acceso a la Function. No publiques los endpoints sin esos controles.

---

## 10. SEO y Metadatos

### Open Graph / Twitter Card

Definidos en `src/app/layout.tsx` usando la API de metadatos de Next.js.

| Tag | Valor |
|---|---|
| `og:title` | "NovaSeguros — Protección Premium en Costa Rica" |
| `og:image` | `/opengraph-image` (generada dinámicamente, 1200×630 px) |
| `twitter:card` | `summary_large_image` |

### OG Image dinámica

`src/app/opengraph-image.tsx` usa la API `ImageResponse` de Next.js para generar la imagen en el servidor. Muestra fondo navy con degradado, nombre de la marca en dorado y tagline.

### JSON-LD (Structured Data)

Bloque `<script type="application/ld+json">` incrustado en `layout.tsx` con schema `InsuranceAgency` de Schema.org:
- Nombre, descripción, URL, teléfono, email, logo
- Dirección (San José, Costa Rica)
- Horario de apertura
- `aggregateRating`: 4.9/5 con 500 reseñas

### `<html lang>` dinámico

El componente `LangHtmlSync` actualiza `document.documentElement.lang` a `"es"` o `"en"` según el idioma activo.

---

## 11. Animaciones (Reveal)

Las animaciones de entrada al scroll están implementadas con `IntersectionObserver` (sin dependencia externa) en `src/components/Reveal.tsx`.

Secciones con animaciones activas:
- **Services**: headers de sección + tarjetas individuales (delay escalonado: índice × 60 ms)
- **WhyUs**: pilares con delay escalonado
- **HowItWorks**: steps + stats
- **Testimonials**: tarjetas de reseñas
- **FAQ**: items del acordeón

---

## 12. Despliegue

### Aprovisionamiento y despliegue

1. Crear Azure SQL, habilitar y comprobar cifrado en reposo, TLS, firewall, copias y retención compatibles con la política. Aplicar una sola vez `azure-leads/schema.sql` y otorgar a la identidad de la aplicación únicamente `SELECT`, `INSERT`, `UPDATE` y `DELETE` sobre `dbo.LeadOutbox`.
2. Desplegar `azure-leads` como Function App Node.js v4, configurar las variables anteriores y `AzureWebJobsStorage` para que el timer se ejecute. Proteger el endpoint y los secretos con controles de red y acceso adecuados. No registrar cuerpos ni credenciales en telemetría.
3. Configurar en Cloudflare los secretos y el origen público exacto, disponible también durante el build. Ajustar el nombre del Worker y la autorreferencia en `wrangler.jsonc`; ejecutar `npm run cf:build`, verificar el Worker y luego `npm run cf:deploy`. Configurar rate limiting en el perímetro. No usar la integración antigua.
4. Crear alertas de Azure Monitor con un grupo de acción operativo para los eventos `LEAD_PERSISTENCE_FAILED`, `LEAD_DELIVERY_CONFIGURATION_INVALID`, `LEAD_QUEUE_PROCESSING_FAILED`, `LEAD_RETENTION_FAILED`, `LEAD_REVIEW_REQUIRED`, `LEAD_LEASE_LOST` y `LEAD_EXPIRED_UNDELIVERED`. Alertar también si falta `LEAD_QUEUE_HEARTBEAT` durante el intervalo operativo definido. Estos eventos no crean alertas por sí solos.
5. Antes de abrir tráfico, probar formulario, chatbot, Elite, consentimiento, caída de SQL y NovaFlow, reintento tras pérdida de respuesta, duplicados, alertas y recuperación. Verificar el `201` en NovaFlow sin copiar datos personales a tickets o logs.

La cola elimina hasta 100 registros por minuto cuyo último cambio supera 24 meses, excluyendo leases activos. Los registros no entregados expirados generan un evento de alerta. Supervisa el funcionamiento del timer y la antigüedad de los registros para detectar retrasos de limpieza; el plazo depende de que el servicio esté operativo y no exista acumulación. Revisa y aplica también las solicitudes de eliminación, copias y retención en todos los demás sistemas; esta limpieza no cubre automáticamente el CRM ni los respaldos.

Para un `409` o un registro en `review`, un operador debe investigar y reconciliar el resultado con NovaFlow antes de cualquier reenvío. No cambiar estados ni reenviar a ciegas. Durante la rotación de la clave de reservas, conservar temporalmente la anterior en `LEAD_RESERVATION_PREVIOUS_SECRET` para permitir reintentos pendientes.

---

## Checklist de verificación

- [ ] SQL, Function, Worker, secretos y controles de acceso configurados
- [ ] `npx tsc --noEmit` sin errores
- [ ] `npm run build` exitoso
- [ ] Lead de prueba recibido en NovaFlow (verificar en el CRM)
- [ ] OG image visible al compartir en redes (`/opengraph-image`)
- [ ] Navbar scroll-spy funcional en todas las secciones
- [ ] ChatBot completa el flujo y envía el lead
- [ ] Consulta Elite conserva el plan elegido y llega al canal configurado
- [ ] Ante un fallo de entrega, formulario y chat ofrecen reintento o WhatsApp
- [ ] Alertas y procedimiento de revisión comprobados
