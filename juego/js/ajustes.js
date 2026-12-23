// ============================================================
//  AJUSTES DEL JUEGO: este es el archivo para empezar a tocar.
//  Cambiá un valor, guardá y recargá la página.
// ============================================================
window.AJUSTES = {
  presupuesto: 100,        // puntos para gastar en vehículo e instrumentos
  velocidadTiempo: 12,     // 12 = un minuto de juego son 12 minutos de tormenta
  velocidadEspera: 10,     // cuántas veces más rápido pasa el tiempo al esperar
  fotosMaximas: 12,
  danioGranizo: 1,         // 0 = el granizo no hace nada, 2 = el doble
  danioTornado: 1,
  embudos: true,           // false = nunca aparecen tornados
  frecuenciaTornados: 1,   // 2 = el doble de tornados
  velocidadViaje: 10,      // cuántas veces más rápido va todo en el viaje rápido

  // velocidad: unidades por segundo (el vehículo anda entre 35 y 45). bateria: segundos de vuelo.
  dron: { velocidad: 130, bateria: 90, recarga: 1.5 },

  // La red social de mentira. generosidad: 2 = el doble de likes y seguidores.
  red: { seguidoresIniciales: 12, generosidad: 1, segundosLikes: 20 },
  calidad: "auto",         // "auto", "baja", "media" o "alta"

  // precio: puntos. velocidad: km/h. campo: qué tan bien anda fuera del camino (0 a 1).
  // blindaje: cuánto aguanta (0 a 1). lugares: cuántos instrumentos entran.
  vehiculos: [
    { id: "auto", nombre: "Auto común", precio: 15, velocidad: 140, campo: 0.3, blindaje: 0.15, lugares: 3, color: "#c8402f",
      texto: "Barato y rápido en la ruta. En el barro se queda, y el granizo lo abolla." },
    { id: "camioneta", nombre: "Camioneta 4x4", precio: 35, velocidad: 125, campo: 0.75, blindaje: 0.4, lugares: 4, color: "#e8a317",
      texto: "Buena en todo. Puede cortar camino por el campo." },
    { id: "furgon", nombre: "Furgón laboratorio", precio: 30, velocidad: 110, campo: 0.35, blindaje: 0.35, lugares: 6, color: "#f2f2ee",
      texto: "Lento, pero entran casi todos los instrumentos." },
    { id: "blindado", nombre: "Blindado", precio: 55, velocidad: 105, campo: 0.6, blindaje: 0.9, lugares: 4, color: "#4c5a4a",
      texto: "Hecho para entrar en lo peor. Caro y lento." }
  ],

  // "necesita" es otro instrumento que hay que llevar para que este sirva
  instrumentos: [
    { id: "radar", nombre: "Radar móvil", precio: 25, lugares: 2, texto: "Dibuja la lluvia en el mapa y te dice hacia dónde va cada tormenta." },
    { id: "rayos", nombre: "Detector de rayos", precio: 10, lugares: 1, texto: "Marca en el mapa dónde cae cada rayo. Más barato que el radar, menos claro." },
    { id: "reflex", nombre: "Cámara réflex", precio: 20, lugares: 1, texto: "Más zoom y exposición más larga: los rayos salen aunque dispares un poco tarde." },
    { id: "disparador", nombre: "Disparador de rayos", precio: 10, lugares: 1, necesita: "reflex", texto: "Saca la foto solo cuando ve un rayo. Necesita la réflex." },
    { id: "estacion", nombre: "Estación meteorológica", precio: 10, lugares: 1, texto: "Mide temperatura, humedad y viento desde el techo. Suma puntos de ciencia." },
    { id: "globo", nombre: "Globo sonda", precio: 15, lugares: 1, texto: "Se suelta una vez, a menos de 15 km de la tormenta. Suma muchos puntos de ciencia." },
    { id: "reja", nombre: "Reja antigranizo", precio: 10, lugares: 1, texto: "Protege los vidrios: el granizo hace menos de la mitad de daño." }
  ],

  // Cuánto vale cada parte del resultado (conviene que sumen 100)
  puntos: { foto: 50, entrar: 25, ciencia: 15, vehiculo: 10 }
};
