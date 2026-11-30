# 🏰 Al-Meow Palace: historial de cambios y próximas mejoras

> Documento para retomar el proyecto en el futuro.
> Última actualización: **30 de noviembre de 2026** · Web: https://gatitosmiau.vercel.app (inglés) · https://gatitosmiau.vercel.app/es/ (español)

---

## 1. Estado actual (en una mirada)

| Área | Estado |
|------|--------|
| Web publicada en Vercel (rama `main`) | ✅ Funcionando |
| Inglés en `/` (público de EE. UU.) y español en `/es/` | ✅ |
| Diseño pensado primero para celular | ✅ |
| Sala del Trono 3D con avatares de gato | ✅ (3 tronos vacantes) |
| Título de Mecenas Fundador | ✅ (disponible) |
| SEO técnico (hreflang, canonical, sitemap, datos estructurados, OG) | ✅ ~81/100 |
| Aviso a Bing (IndexNow) | ✅ Enviado el 30/11/2026 |
| Google Search Console (sitemap e indexación) | ⏳ **Pendiente, lo haces tú** |
| Fotos reales de los gatos y de Mr. Gean | ⏳ **Pendiente** |
| Redes sociales, dominio propio | ⏳ **Pendiente** |
| Donantes reales en tronos y muro | ⏳ Aún no hay (todo empieza vacío, a propósito) |

---

## 2. Qué se cambió y por qué

### Fase 1: Revisión inicial (problemas encontrados en la web original)
- 🔴 **Ranking de donantes inventado:** el ranking mostraba "jeques" falsos, entre ellos un nombre real ("Sheikh Hamdan Al-Maktoum", el príncipe heredero de Dubái), y un total recaudado falso ($107k–$112k). En una web que pide dinero real, eso es publicidad engañosa y puede llevar a que PayPal congele la cuenta. **Se eliminó.**
- Afirmaciones incorrectas: "protección al comprador" en PayPal (no aplica a donaciones), "santuario de Oriente Medio" (está en Lima) y medidores de hambre falsos.
- Errores técnicos:
  - La traducción con JavaScript borraba los íconos de los botones.
  - Había textos sin traducir.
  - Las preguntas frecuentes mencionaban métodos de pago que ya no existían.
  - Las ilustraciones tenían otros nombres dentro ("Sultán Oliver I", "Princesa Cleo"…).

### Fase 2: Rediseño honesto y SEO (commit `75ca790`)
- La web se genera como **HTML estático por idioma** desde `src/`, con el script `scripts/build.mjs`, que no necesita dependencias.
- Enfoque honesto con humor: *"Un palacio de mentira para gatos de verdad"*.
- **SEO:** títulos y descripciones con palabras clave, `hreflang`, `canonical`, datos estructurados (WebSite, WebPage, Person, FAQPage), sitemap con imágenes, imágenes para redes por idioma, íconos PNG, manifest y página 404.
- **Seguridad y rendimiento:** CSP, HSTS, Permissions-Policy, caché de 1 año con hash de versión, Three.js con SRI.
- **Accesibilidad:** enlace para saltar al contenido, pestañas ARIA usables con teclado, respeto a "reducir movimiento" y la web funciona sin JavaScript.

### Fase 3: Enfoque EE. UU., celular primero y tronos 3D (commit `75ca790`)
- **Inglés como página principal** y español en `/es/`. Si el navegador está en otro idioma, se muestra una barra que sugiere cambiarlo (nunca redirige, para no afectar el SEO).
- **Montos en USD:** de US$ 10 a US$ 1,000, con títulos de broma (Squire → Grand Sheikh).
- **Sala del Trono 3D:**
  - Tronos de oro, plata y bronce, cada uno con su gato 3D con corona, del color que elija el donante.
  - Los tronos vacíos muestran un gato fantasma con "YOU?" / "¿TÚ?".
  - Se puede arrastrar para girar la escena y tocar un trono para ver su tarjeta.
- **Mecenas Fundador:** quien done primero se queda con el título para siempre.
- **Celular:** carruseles deslizables, barra fija de "Donar" que dice cuántos tronos quedan vacíos, y botón principal visible en la primera pantalla.

### Fase 4: Arreglo del despliegue (commit `172242e`)
- Vercel fallaba porque detectaba un script `build` y buscaba una carpeta `public/`. Se renombró el script a **`generate`**.

### Fase 5: Mejoras de la auditoría SEO (commit `089525d`)
- 🔴 **QR de cripto aplastados:** eran capturas completas de Binance metidas en un cuadrado. Se recortó solo el código QR (`assets/qr-usdt-code.jpg`, `assets/qr-btc-code.jpg`). Los originales siguen en `assets/qr-*.jpeg`.
- **Página por gato y página de novedades.** Solo se crean con contenido real, para que Google no vea páginas vacías.
- Espacio para la **foto de Mr. Gean**, **fecha visible de actualización**, **`llms.txt`** e **IndexNow** (`npm run indexnow`).
- Cada build borra las páginas generadas que ya no correspondan.

---

## 3. Cómo funciona el proyecto

```
src/site.config.json     ← DATOS REALES: pagos, donantes, tronos, fotos, redes, novedades
src/content/en.json      ← todos los textos en inglés
src/content/es.json      ← todos los textos en español
scripts/build.mjs        ← generador (npm run generate)
scripts/serve.mjs        ← vista previa local (npm run dev → http://localhost:4173)
scripts/indexnow.mjs     ← avisa a Bing de los cambios (npm run indexnow)
app.js / styles.css      ← interactividad (copiar, pestañas, 3D) y diseño
```

**Archivos GENERADOS (no editarlos a mano):** `index.html`, `es/index.html`, `cats/…`, `es/gatos/…`, `updates/`, `es/novedades/`, `404.html`, `sitemap.xml`, `site.webmanifest`, `llms.txt` y `<clave>.txt`.

### Flujo para cualquier cambio
```powershell
npm run generate        # 1. regenerar la web
npm run dev             # 2. (opcional) revisar en http://localhost:4173
git add -A
git commit -m "mensaje"
git push                # 3. publicar (Vercel tarda ~1 min)
npm run indexnow        # 4. avisar a Bing cuando ya esté publicado
```

### Agregar un donante real (solo después de confirmar el pago y con su permiso)
En `src/site.config.json` → `donors`:
```json
{ "name": "Jane from Miami", "country": "US", "amount": 1200, "currency": "USD", "date": "2026-12-05", "message": "For the kittens!", "avatarColor": "#F4A340" }
```
Con eso se actualizan solos los tronos 3D, el Mecenas Fundador (la fecha más antigua), el Muro de Honor y la barra "X tronos vacíos". Los mínimos para cada trono están en `thrones.minimums` (USD 1000 / 500 / 250).

### Activar la página de un gato
1. Pon su foto real en `assets/` y la ruta en `cats[].photo`.
2. Escribe su historia en `src/content/en.json` (y `es.json`) → `cats.items.<id>.story`, una lista de párrafos con **150 palabras como mínimo**.

### Activar novedades
`updates`: `[{ "date": "2026-12-10", "en": "…", "es": "…", "image": "assets/foto.jpg" }]`

---

## 4. Próximas mejoras (por prioridad)

### 🔴 Alta: lo que más impacto tiene (lo haces tú)
- [ ] **Google Search Console:** enviar `https://gatitosmiau.vercel.app/sitemap.xml` y pedir la indexación de `/` y `/es/`. Google todavía muestra la versión vieja con los "jeques".
- [ ] **Fotos reales** de los 9 gatos (`cats[].photo`) y de Mr. Gean (`caretaker.photo`). Es lo que más confianza genera y lo que más donaciones trae.
- [ ] **Historia de cada gato** (150 palabras o más) para activar sus páginas propias.
- [ ] **Redes sociales:** TikTok o Instagram con videos cortos de los gatitos, enlazadas en `social`. Es la principal fuente de visitas para este tipo de web.
- [ ] **Publicar en Reddit** (r/cats, r/aww, r/kittens) con el enlace. Trae visitas y enlaces de otros sitios.

### 🟡 Media
- [ ] **Dominio propio** (por ejemplo `almeowpalace.com`, unos 12 USD al año). Da más confianza y es mejor para el SEO. Después hay que actualizar `siteUrl` en el config y regenerar.
- [ ] **Novedades con fecha** de forma regular (cómo crecen los gatitos, visitas al veterinario, en qué se usó el dinero).
- [ ] **Meta mensual y gastos reales** (`fundraising`, `monthlyCosts`). Activan la barra de progreso y la tabla de transparencia.
- [ ] **Pago con tarjeta** con Ko-fi o Buy Me a Coffee (`payments.card.url`). Facilita donar a gente de EE. UU. que no usa PayPal.
- [ ] **Volver a agregar Yape** para Perú, si se quiere. El código QR antiguo está en `assets/qr-yape.*`.
- [ ] **Actualizar la vista previa en redes:** pegar el enlace en el Sharing Debugger de Facebook (developers.facebook.com/tools/debug) y pulsar "Scrape Again", para que WhatsApp y Facebook dejen de mostrar la imagen vieja.

### 🔵 Ideas para el código (cuando quieras retomar)
- [ ] Banderas como imágenes en lugar de emoji (en Windows los emoji de bandera se ven como letras "US").
- [ ] Una imagen para redes propia de cada página de gato, cuando tengan foto.
- [ ] Animación o confeti cuando alguien vuelve desde PayPal (requiere una página de "gracias" configurada como retorno en PayPal).
- [ ] Contador público de donantes reales.
- [ ] Más idiomas (por ejemplo portugués), creando un `src/content/pt.json` y agregando `pt` a `LANGS` en `build.mjs`.
- [ ] Medir con PageSpeed Insights (hoy no se pudo porque se agotó la cuota de la API). Revisar LCP e INP en celular.

---

## 5. Reglas que no hay que romper

1. **Nunca publicar donantes, montos ni totales inventados.** Los tronos vacíos ya funcionan para motivar el ego; si los datos fueran falsos, la web se convertiría en una estafa.
2. **Mantener el aviso:** no es una ONG ni una 501(c)(3), y las donaciones no son deducibles.
3. **Los montos de impacto son aproximados** ("US$ 10 ≈ 3 días de comida"). Si cambian los precios reales, hay que corregirlos en `impact.tiers`.
4. Si cambian las billeteras o cuentas, hay que actualizar **tanto el texto como el QR**, y revisar que coincidan.

---

## 6. Historial de commits

| Commit | Descripción |
|--------|-------------|
| `089525d` | SEO: páginas por gato y de novedades con control de calidad, QR corregidos, IndexNow, llms.txt |
| `172242e` | Arreglo del despliegue en Vercel (script `generate`) |
| `75ca790` | Rediseño con EE. UU. como público principal, celular primero, Sala del Trono 3D y generador estático por idioma |
| `a99024a` y anteriores | Versión original (ranking de jeques inventado, ya eliminado) |
