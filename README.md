# El clima de Valentino

Un asistente para cazar tormentas desde lejos y sin riesgos. Funciona solo, sin IA, sin claves y sin servidor.

## Verlo en la computadora
Abrí `index.html` con doble clic. Hace falta internet para traer el pronóstico.

## Qué archivo toca cada cosa
- `js/configuracion.js`: título, colores, zoom, cantidad de puntos, velocidad. **Empezá por acá.**
- `js/caza.js`: la fórmula del puntaje de caza y el porqué de cada ingrediente.
- `js/vivo.js`: radar, satélite y alertas oficiales.
- `js/bitacora.js`: la distancia al rayo y la bitácora.
- `js/capas.js`: las capas, sus explicaciones, sus fuentes y las fórmulas de tormenta y rayos.
- `js/clima.js`: de dónde salen los datos.
- `js/app.js`: el mapa y los controles.
- `estilos.css`: el aspecto.

Antes de un cambio grande, guardá una copia de la carpeta.

## Tres experimentos para empezar
1. Cambiá los colores de la temperatura en `configuracion.js`.
2. En `capas.js`, cambiá cuánto pesa cada ingrediente en `indiceTormenta` y mirá qué pasa en el mapa.
3. Agregá una capa de ráfagas: copiá la de viento, ponele otro nombre, usá `h.wind_gusts_10m[i]`, sumá sus colores en `configuracion.js` y agregá `"wind_gusts_10m"` a `VARIABLES_MAPA` en `clima.js`.

## Límites gratuitos
Open-Meteo permite hasta 600 consultas por minuto, 5.000 por hora y 10.000 por día, solo para uso no comercial (sin publicidad ni suscripciones).
Cada carga del mapa gasta unas 121: algo más de una por cada punto de la grilla (12 × 9) y dos por la ciudad. Las oportunidades cercanas suman unas 27, y si no hay ninguna cerca, la búsqueda lejana puede sumar unas 53. En total son entre 50 y 67 cargas por día, y unas 3 por minuto.
Volver a una zona vista hace menos de una hora no gasta nada, mientras no se cierre la página.

## Publicarlo gratis
Con GitHub Pages: un adulto crea la cuenta y un repositorio público, sube el contenido de esta carpeta y activa Pages en Settings > Pages.
El sitio queda público: no pongas apellido, escuela ni dirección.

## Fuentes y licencias
- Pronóstico: Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
- Rayos previstos: estimación propia, CAPE × lluvia, según Romps y otros, [Science, 2014](https://escholarship.org/uc/item/0x75w0pj).
- Rayos, promedio de cada mes: [WGLC v2026](https://doi.org/10.5281/zenodo.20277101), datos de la red WWLLN, 2010-2025. `datos/rayos.js` es una versión reducida y se comparte con licencia CC BY-SA 4.0. Citar:
  - Kaplan y Lau (2021), Earth System Science Data 13, 3219-3237, doi:10.5194/essd-13-3219-2021
  - Kaplan y Lau (2022), Earth System Science Data 14, 5665-5670, doi:10.5194/essd-14-5665-2022
- Radar: [Weather data by RainViewer](https://www.rainviewer.com/), para uso personal y educativo, hasta 100 pedidos por minuto.
- Satélite: NASA GIBS (GOES e Himawari) y EUMETSAT (Meteosat).
- Alertas: Organización Meteorológica Mundial y National Weather Service.
- Ciudades: GeoNames. Mapa: Natural Earth (dominio público). Leaflet (licencia BSD).
