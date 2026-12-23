# El clima de Valentino

Un mapa del clima que funciona solo, sin IA, sin claves y sin servidor.

## Verlo en la computadora
Abrí `index.html` con doble clic. Hace falta internet para traer el pronóstico.

## Qué archivo toca cada cosa
- `js/configuracion.js`: título, colores, zoom, cantidad de puntos, velocidad. **Empezá por acá.**
- `js/capas.js`: las capas, sus explicaciones y la fórmula del riesgo de tormenta.
- `js/clima.js`: de dónde salen los datos.
- `js/app.js`: el mapa y los controles.
- `estilos.css`: el aspecto.

Antes de un cambio grande, guardá una copia de la carpeta.

## Tres experimentos para empezar
1. Cambiá los colores de la temperatura en `configuracion.js`.
2. En `capas.js`, cambiá cuánto pesa cada ingrediente en `indiceTormenta` y mirá qué pasa en el mapa.
3. Agregá una capa de ráfagas: copiá la de viento, ponele otro nombre, usá `h.wind_gusts_10m[i]` y sumá sus colores en `configuracion.js`. El dato ya se está pidiendo.

## Límites gratuitos
Open-Meteo permite hasta 600 consultas por minuto, 5.000 por hora y 10.000 por día, solo para uso no comercial (sin publicidad ni suscripciones).
Cada carga del mapa gasta unas 109: una por cada punto de la grilla (12 × 9) y una por la ciudad. Son unas 90 cargas por día y unas 5 por minuto.
Volver a una zona vista hace menos de una hora no gasta nada, mientras no se cierre la página.

## Publicarlo gratis
Con GitHub Pages: un adulto crea la cuenta y un repositorio público, sube el contenido de esta carpeta y activa Pages en Settings > Pages.
El sitio queda público: no pongas apellido, escuela ni dirección.

## Créditos
Weather data by Open-Meteo.com (CC BY 4.0). Ciudades: GeoNames. Mapa: Natural Earth (dominio público). Leaflet (licencia BSD).
