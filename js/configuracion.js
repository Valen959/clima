// ============================================================
//  CONFIGURACIÓN: este es el archivo para empezar a tocar.
//  Cambiá un valor, guardá y recargá la página.
// ============================================================
window.CONFIG = {
  titulo: "El clima de Valentino",

  subtitulo: "Asistente para cazar tormentas, de lejos y sin riesgos",

  // Capa que se ve al abrir: caza, cape, tapa, rocio, cizalla, temperatura, lluvia, nubes, presion, viento,
  // tormenta, rayos o rayosMes
  capaInicial: "caza",

  // Qué tan cerca se ve el mapa al elegir una ciudad (3 = continente, 9 = muy cerca)
  zoomCiudad: 6,

  // Puntos de la grilla. Más puntos = más detalle, pero cada punto
  // gasta algo más de una consulta del límite gratuito (10.000 por día).
  columnas: 12,
  filas: 9,

  // Oportunidades: desde qué puntaje se muestran y hasta cuántos km es "cerca"
  // (los puntos cercanos se buscan hasta unos 230 km)
  puntajeMinimo: 3.5,
  distanciaCerca: 250,

  // Días de pronóstico (máximo 14 sin gastar consultas de más)
  dias: 7,

  // Transparencia de los colores sobre el mapa: 0 = invisible, 1 = sólido
  opacidad: 0.78,

  // Velocidad de la animación: milisegundos por cada hora
  velocidad: 450,

  // Colores de cada capa: [valor, color]. Entre dos valores, el color se mezcla solo.
  colores: {
    caza:        [[0,"#ffd35c00"],[1.5,"#ffe9ad"],[3.5,"#fbb03b"],[5.5,"#e4572e"],[7.5,"#a81c4b"],[10,"#3d0b3f"]],
    cape:        [[0,"#ffe5cc00"],[250,"#ffe0c2"],[1000,"#fdae6b"],[2000,"#ee6a24"],[3500,"#b03a06"],[6000,"#5c1a02"]],
    tapa:        [[0,"#d9d6ea00"],[25,"#d9d6ea"],[75,"#aca6d3"],[150,"#7566b0"],[300,"#3f2580"]],
    rocio:       [[-10,"#a5743a"],[0,"#d8b98a"],[8,"#f1efe9"],[14,"#9fd0a8"],[18,"#4aa564"],[25,"#0c5b34"]],
    cizalla:     [[0,"#dcebf7"],[5,"#c2dbef"],[10,"#8dbce0"],[20,"#3a83bf"],[35,"#0f3f7a"]],
    temperatura: [[-20,"#123a7a"],[-5,"#2f74c0"],[5,"#8fbfe6"],[14,"#f1efe9"],[22,"#f7bd7a"],[30,"#e2672f"],[42,"#8a1c1c"]],
    lluvia:      [[0,"#2b7bd000"],[0.1,"#b9dcf7"],[1,"#7db8ec"],[4,"#2f7fd1"],[10,"#174f9e"],[25,"#0b2658"]],
    nubes:       [[0,"#6f7c8c00"],[25,"#c3cad233"],[60,"#a3adb9"],[100,"#5d6978"]],
    presion:     [[980,"#5b2a86"],[1000,"#a98bc9"],[1013,"#f1efe9"],[1025,"#7fb79a"],[1045,"#1c6446"]],
    viento:      [[0,"#e6f3f1"],[15,"#a8d8d0"],[35,"#4fa79e"],[60,"#1d6f6d"],[100,"#0a3a40"]],
    tormenta:    [[0,"#ffd35c00"],[15,"#ffe59a"],[35,"#fbb03b"],[60,"#e4572e"],[100,"#7a0f2b"]],
    rayos:       [[0,"#ffe14d00"],[0.3,"#fff0a3"],[2,"#ffd21f"],[8,"#f08a24"],[20,"#c2386b"],[50,"#4b1470"]],
    rayosMes:    [[0,"#ffe14d00"],[1,"#fff0a3"],[5,"#ffd21f"],[20,"#f08a24"],[80,"#c2386b"],[300,"#4b1470"]]
  }
};
