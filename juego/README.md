# Cazatormentas

El juego del sitio: elegís dónde esperar la tormenta, armás el vehículo y los instrumentos, manejás y sacás la foto.
Se abre en `juego/` (en la computadora, con doble clic en `juego/index.html`). No usa IA, claves ni servidor.

## Cómo se juega
- **Manejar:** flechas o W A S D, o los botones de la pantalla. Tocando el mapa chico, el vehículo va solo por los caminos.
- **Cámara:** barra espaciadora (o el botón). Arrastrá para apuntar y usá el zoom. Espacio otra vez para sacar la foto.
- **T:** esperar (el tiempo pasa más rápido). **G:** soltar el globo. **C:** guardar la cámara.
- **V:** viaje rápido. Va solo hasta la tormenta (o adonde tocaste en el mapa) y todo pasa 10 veces más rápido.
- **R:** lanzar o guardar el dron. Se maneja con las mismas flechas, **Q** sube, **E** baja y espacio saca la foto. El vehículo sigue solo.
- **M:** medir (rayos, viento, lluvia, granizo, tornados y el aire con el dron).

## Tornados
Aparecen en tormentas fuertes, de EF0 a EF3. Pueden pasarte por arriba, romper un instrumento o destrozar el vehículo.

## TormentaGram y objetivos
Es una red social **de mentira**: nada se sube a internet. Las fotos publicadas, los seguidores, los likes, los puntos de ciencia y los objetivos quedan guardados en este navegador. Cada rango de ciencia suma 5 puntos para el garaje.

## Qué es real y qué no
- **Real:** en las expediciones, el pronóstico (modelo GFS de NOAA) que había horas antes, y dónde y cuándo cayeron los rayos (satélite GOES). Los pueblos están donde están.
- **Imaginado:** la forma de las nubes, la lluvia, el granizo, los tornados, la red social, los caminos y el campo. Las distancias se ven comprimidas, como en cualquier juego.
- **"Pronóstico de hoy":** usa Open-Meteo (gasta unas 33 consultas y se guarda una hora). Las tormentas se inventan a partir de esos números.

## Qué archivo toca cada cosa
- `js/ajustes.js`: **empezá por acá.** Precios, vehículos, instrumentos, velocidad del tiempo, puntos.
- `js/juego.js`: pantallas, manejo, foto y puntaje.
- `js/mundo.js`: el dibujo en 3D (cielo, nubes, campo, vehículo, rayos).
- `js/tormentas.js`: cómo se mueven las tormentas.
- `js/dron.js`: cómo vuela el dron.
- `js/ciencia.js`: las mediciones y sus puntos.
- `js/red.js`: TormentaGram, los objetivos y los rangos.
- `js/sonido.js`: motor, lluvia y truenos.
- `datos/expediciones.js`: los datos de cada expedición. Se arma con `herramientas/armar_expediciones.py`, donde se puede agregar una fecha nueva.

## Tres experimentos
1. En `ajustes.js`, hacé un vehículo nuevo copiando uno.
2. Poné `velocidadTiempo: 6` para que las tormentas vayan más lentas.
3. En `juego.js`, en `evaluar()`, cambiá cuántos puntos vale un rayo.

## Fuentes y licencias
NOAA GFS y GOES-R GLM (datos públicos), [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), three.js (licencia MIT, `vendor/LICENSE-three`), GeoNames y Natural Earth.
