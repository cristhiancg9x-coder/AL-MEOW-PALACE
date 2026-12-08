# 🔎 Qué hacen las campañas que más recaudaron, y qué copiamos

> Investigación del 7 de diciembre de 2026 para Al-Meow Palace.

## 1. Las campañas analizadas

| Campaña | Resultado | Lo que la hizo funcionar |
|---|---|---|
| **#TeamTrees** (MrBeast y Mark Rober, 2019) | Meta de 20 millones de dólares; casi 8 millones en las primeras semanas y más de 23 millones para 2021 | **"1 dólar = 1 árbol"**, una equivalencia que cualquiera entiende al instante. Una **lista pública de donantes**: cuando **Elon Musk** donó 1 millón (1 millón de árboles), su donación apareció **arriba del todo** en la web, y eso se volvió noticia mundial. Meta pública con contador. |
| **1 Billion Meals** (Sheikh Mohammed bin Rashid, Emiratos, Ramadán 2022 y 2023) | 1.000 millones de comidas en menos de un mes (2022); 750 millones de AED de 120.000 donantes en 20 días (2023) | **La unidad es la "comida"**, no el dinero. **Meta gigante y concreta.** El propio jeque **completó la meta** con un aporte personal de 400 millones de comidas (el gran mecenas que cierra la campaña). **Muchos canales**: web, transferencia y central telefónica. Subastas de números de teléfono VIP y de arte. **Fecha límite** (Ramadán). |
| **GoFundMe** (sus propias guías) | La mayor plataforma de donaciones personales | Al menos **5 fotos** y **video**. Historia de **400 palabras o más**. **Compartir 6 a 10 veces en los primeros 3 días** duplica la probabilidad de llegar a la meta. **Novedades** en la primera semana y luego cada semana. **Desglosar los costos** de la meta. |
| **charity: water** | Una de las ONG con más donantes recurrentes | **Prueba de cada donación** con fotos, GPS e historias reales (WaterProof). **Donación mensual** ("The Spring"). Transparencia total sobre a dónde va el dinero. |

## 2. Qué ya teníamos (sin saberlo, ya copiábamos a los mejores)

| Método | Dónde está en nuestra web |
|---|---|
| Ranking público de grandes donantes (el "momento Elon Musk") | 👑 **Sala del Trono 3D**: los 3 mayores mecenas, con su avatar, a la vista de todos |
| Ser el primero | 🏅 **Mecenas Fundador** |
| Fotos (5 o más) y video | ✅ 6 fotos reales y 7 videos reales con fecha |
| Prueba de que el dinero llega a los gatos | ✅ Videos con la etiqueta "REAL" y su fecha, sección de transparencia y aviso de que no es una ONG |
| Muchos canales de pago | ✅ PayPal, cripto, BCP (y tarjeta, si configuras un enlace) |
| Compartir fácil | ✅ Botones de WhatsApp, Facebook, X y Telegram |

## 3. Qué copié ahora en la web

1. **La equivalencia "US$ 1 ≈ 1 día de comida para 1 gato"** (al estilo de #TeamTrees y 1 Billion Meals). Aparece en la portada y en la sección "Tu aporte". Es una cifra **conservadora**: con nuestros precios de referencia, US$ 1 alcanza para algo más de 2 días de comida de un gato.
2. **El "Desafío Real" (donaciones igualadas)**, como el jeque que completó la meta. Es un bloque que aparece solo cuando un mecenas real se compromete a igualar las donaciones ("cada dólar vale doble hasta US$ X, hasta tal fecha"). Se activa en `src/site.config.json` → `challenge`. **Nunca lo actives sin un mecenas real**: sería publicidad engañosa.
3. **Una meta en dólares con barra de progreso.** Se activa en `src/site.config.json` → `goal`, con el monto, lo recaudado y la fecha, siempre con cifras reales.

## 4. Lo que te toca hacer a ti (no se puede hacer con código)

- [ ] **Compartir 6 a 10 veces en los primeros 3 días** después de cada novedad: grupos de WhatsApp, TikTok, Instagram, Reddit (r/cats, r/aww).
- [ ] **Publicar una novedad cada semana** (en `updates`), con foto o video y fecha.
- [ ] **Pon una meta concreta y desglosa sus costos.** Por ejemplo: "US$ 600 = vacunas, desparasitación y comida de los 5 bebés por 2 meses". Una meta concreta convence más que "ayúdanos".
- [ ] **Busca un "mecenas que iguale" donaciones** (un familiar, una empresa o un veterinario amigo) y activa el Desafío Real. Es la táctica más fuerte de la lista.
- [ ] **Prueba con donaciones mensuales.** En PayPal, revisa si tu cuenta permite activar donaciones recurrentes ("Make this a monthly donation").
- [ ] **Graba un video de los 5 bebés.** Es lo que más conmueve y todavía no lo hay.
- [ ] Para más adelante: **subastas o rifas** (como hicieron en Emiratos), por ejemplo de un dibujo o una foto firmada de la pandilla.

## Fuentes
- [Team Trees, Wikipedia](https://wikipedia.com/wiki/Team_Trees)
- [Musk donates $1 million to help plant 20 million trees (AP / WSVN)](https://wsvn.com/news/us-world/elon-musk-donates-1-million-to-help-plant-20-million-trees/)
- [Arbor Day Foundation, #TeamTrees milestone](https://www.arborday.org/media/pressreleases/pressrelease.cfm?id=484)
- [Mohammed bin Rashid donates 400 million meals, achieving 1 billion meals in less than a month](https://www.protocol.dubai.ae/en/media-listing/news-events/mohammed-bin-rashid-donates-400-million-meals-achieving-1-billion-meals-in-less-than-month/)
- [1 Billion Meals Endowment raises AED 750 million from 120k contributors](https://mediaoffice.ae/en/news/2023/april/13-04/1-billion-meals-endowment-campaign-raises-aed750-million-from-120k-contributors)
- [UAE '1 Billion Meals' drive, Khaleej Times](https://www.khaleejtimes.com/uae/uae-1-billion-meals-drive-records-dh247-million-and-13000-contributors-in-a-week)
- [GoFundMe: 11 mistakes successful fundraisers avoid](https://gofundme.com/c/blog/mistakes-successful-fundraisers-avoid)
- [GoFundMe: Fundraising tips](https://www.gofundme.com/c/fundraising-tips)
- [charity: water, About / 100% model](https://www.charitywater.org/about)
- [charity: water, WaterProof](https://www.charitywater.org/waterproof)
