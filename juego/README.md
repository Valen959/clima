# Cazatormentas

El juego del sitio: elegís dónde esperar la tormenta, armás el vehículo y los instrumentos, manejás y sacás la foto.
Se abre en `juego/` (en la computadora, con doble clic en `juego/index.html`). No usa IA, claves ni servidor.

## Cómo se juega
- **Manejar:** flechas o W A S D, o los botones de la pantalla. Tocando el mapa chico, el vehículo va solo por los caminos.
- **Cámara:** barra espaciadora (o el botón). Arrastrá para apuntar y usá el zoom. Espacio otra vez para sacar la foto.
- **T:** esperar (el tiempo pasa más rápido). **G:** soltar el globo. **C:** guardar la cámara.

## Qué es real y qué no
- **Real:** en las expediciones, el pronóstico (modelo GFS de NOAA) que había horas antes, y dónde y cuándo cayeron los rayos (satélite GOES). Los pueblos están donde están.
- **Imaginado:** la forma de las nubes, la lluvia, el granizo, los embudos, los caminos y el campo. Las distancias se ven comprimidas, como en cualquier juego.
- **"Pronóstico de hoy":** usa Open-Meteo (gasta unas 33 consultas y se guarda una hora). Las tormentas se inventan a partir de esos números.

## Qué archivo toca cada cosa
- `js/ajustes.js`: **empezá por acá.** Precios, vehículos, instrumentos, velocidad del tiempo, puntos.
- `js/juego.js`: pantallas, manejo, foto y puntaje.
- `js/mundo.js`: el dibujo en 3D (cielo, nubes, campo, vehículo, rayos).
- `js/tormentas.js`: cómo se mueven las tormentas.
- `js/sonido.js`: motor, lluvia y truenos.
- `datos/expediciones.js`: los datos de cada expedición. Se arma con `herramientas/armar_expediciones.py`, donde se puede agregar una fecha nueva.

## Tres experimentos
1. En `ajustes.js`, hacé un vehículo nuevo copiando uno.
2. Poné `velocidadTiempo: 6` para que las tormentas vayan más lentas.
3. En `juego.js`, en `evaluar()`, cambiá cuántos puntos vale un rayo.

## Fuentes y licencias
NOAA GFS y GOES-R GLM (datos públicos), [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), three.js (licencia MIT, `vendor/LICENSE-three`), GeoNames y Natural Earth.
