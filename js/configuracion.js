// ============================================================
//  CONFIGURACIÓN: este es el archivo para empezar a tocar.
//  Cambiá un valor, guardá y recargá la página.
// ============================================================
window.CONFIG = {
  titulo: "El clima de Valentino",

  // Capa que se ve al abrir: temperatura, lluvia, nubes, presion, viento,
  // tormenta, rayos o rayosMes
  capaInicial: "temperatura",

  // Qué tan cerca se ve el mapa al elegir una ciudad (3 = continente, 9 = muy cerca)
  zoomCiudad: 6,

  // Puntos de la grilla. Más puntos = más detalle, pero cada punto
  // gasta una consulta del límite gratuito (10.000 por día).
  columnas: 12,
  filas: 9,

  // Días de pronóstico (máximo 14 sin gastar consultas de más)
  dias: 7,

  // Transparencia de los colores sobre el mapa: 0 = invisible, 1 = sólido
  opacidad: 0.78,

  // Velocidad de la animación: milisegundos por cada hora
  velocidad: 450,

  // Colores de cada capa: [valor, color]. Entre dos valores, el color se mezcla solo.
  colores: {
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
