# 🏰 Al-Meow Palace

> Un palacio de mentira para 9 gatos de verdad.
> Web de donaciones para Gatito, Naranjosa, Tomy, Manchas y los 5 recién nacidos, rescatados por **Mr. Gean** en Lima, Perú.

🇺🇸 https://gatitosmiau.vercel.app (inglés, principal) · 🇪🇸 https://gatitosmiau.vercel.app/es/

---

## ✏️ Cómo actualizar la web (sin tocar HTML)

Todo se edita en `src/` y se genera con un comando:

| Quiero cambiar…                                   | Archivo                          |
|---------------------------------------------------|----------------------------------|
| Cuentas BCP, PayPal, cripto, correo, redes        | `src/site.config.json`           |
| Donantes (Muro de Honor, **Tronos 3D** y Mecenas Fundador) | `src/site.config.json` → `donors` |
| Meta del mes / recaudado (barra de progreso)      | `src/site.config.json` → `fundraising` |
| Gastos mensuales (transparencia)                  | `src/site.config.json` → `monthlyCosts` |
| Novedades de los gatos                            | `src/site.config.json` → `updates` |
| Fotos reales de los gatos                         | `src/site.config.json` → `cats[].photo` |
| Textos en español / inglés                        | `src/content/es.json`, `src/content/en.json` |

Luego:

```bash
npm run generate   # regenera index.html, en/index.html, 404.html, sitemap.xml
npm run dev     # build + vista previa en http://localhost:4173
```

> ⚠️ `index.html`, `en/index.html`, `404.html`, `sitemap.xml` y `site.webmanifest` son **generados**: no los edites a mano.

Lo que está vacío (`[]` o `null`) se oculta solo. Los ejemplos de formato están en las claves `_…Example` del config.

**Regla de oro:** publica solo datos reales. Donantes solo con su permiso, cifras solo si son verdaderas.

---

## 🧱 Cómo está hecho

- **HTML estático por idioma** (`/` inglés para EE. UU., `/es/` español), generado por `scripts/build.mjs`, sin dependencias. Cada idioma es una página indexable de verdad, con `hreflang`, `canonical` y Open Graph propios.
- **SEO:** títulos y descripciones con palabras clave locales; JSON-LD (`WebSite`, `WebPage`, `Person`, `FAQPage`); sitemap con `hreflang` e imágenes; imágenes OG por idioma (1200×630); íconos PNG y `site.webmanifest`.
- **Rendimiento:** CSS y JS ligeros, assets con hash de versión (`?v=`) y caché de 1 año; Three.js (Sala del Trono) se carga bajo demanda, con SRI, y solo cuando la sección está cerca.
- **Accesibilidad:** enlace para saltar al contenido, foco visible, pestañas ARIA con teclado, contraste alto, la página funciona sin JavaScript.
- **Seguridad (Vercel):** CSP, HSTS, `Permissions-Policy`, `X-Frame-Options`.
- **Conversión:** CTA siempre visible (barra fija en móvil), selector de impacto con títulos nobiliarios de broma, botones para copiar cuentas, “Avisar que doné” con correo pre-llenado, botones para compartir en WhatsApp/Facebook/X/Telegram.

## 🚀 Despliegue

Vercel sirve los archivos estáticos de la raíz. Haz `npm run generate`, commit y push.

## 👑 Tronos 3D y Mecenas Fundador

- Cada donante en `donors` puede llevar `avatarColor` (ej. `"#F4A340"`), que es el color de su gato 3D con corona.
- Los 3 tronos (oro, plata y bronce) se asignan solos a las donaciones más grandes que superen el mínimo de `thrones.minimums` (en USD).
- El **Mecenas Fundador** es quien tenga la fecha (`date`) más antigua.
- Sin donantes, los tronos se muestran vacantes con "YOU? / ¿TÚ?". **Nunca agregues donantes inventados.**
- La escena 3D (Three.js) se carga solo cuando llegas a esa sección. No se carga con ahorro de datos ni en dispositivos sin WebGL. Con "reducir movimiento" se queda quieta.

## 📄 Páginas extra (se crean solas, solo con contenido real)

- **Página de cada gato** (`/cats/<id>/` y `/es/gatos/<id>/`): pon su foto real en `cats[].photo` y escribe su historia en `src/content/<lang>.json` → `cats.items.<id>.story`, una lista de párrafos con **150 palabras como mínimo**. Si no llega a ese mínimo, la página no se crea, para que Google no vea páginas vacías.
- **Novedades** (`/updates/` y `/es/novedades/`): agrega entradas con fecha en `updates`. La portada muestra las últimas y enlaza a la página completa.
- **Foto de Mr. Gean:** `caretaker.photo`. Aparece en la historia y en los datos para Google.
- Cada `npm run generate` borra y vuelve a crear estas páginas, así que si quitas un gato o una novedad, también desaparece de la web.

## 🔎 Avisar a Bing/ChatGPT de los cambios (IndexNow)

Después de publicar (git push y esperar a que Vercel termine):

```bash
npm run indexnow
```

Envía las URLs del sitemap a IndexNow (Bing, que alimenta la búsqueda de Copilot y ChatGPT). El archivo de clave `<clave>.txt` se genera solo.
