// ============================================================
//  CAPAS: qué muestra cada una y cómo se explica.
//  "valor(h, i)" recibe los datos de un lugar y el número de hora.
// ============================================================

// ÍNDICE DE TORMENTA (0 a 100). Es una fórmula nuestra, NO una alerta oficial.
// Una tormenta fuerte necesita tres ingredientes:
//   1. Energía: aire inestable que quiere subir (CAPE, en J/kg).
//   2. Cizalladura: que el viento cambie mucho con la altura (organiza la tormenta).
//   3. Disparador: algo que la inicie. Usamos la lluvia prevista como pista.
// Sin energía no hay tormenta, por eso la energía multiplica a lo demás.
function indiceTormenta(h, i) {
  const cape = h.cape[i];
  if (cape == null) return null;
  const energia = Math.min(1, Math.sqrt(cape / 3000));
  const cizalla = Math.min(1, diferenciaViento(h, i) / 20);   // 20 m/s ya es mucho
  const disparador = Math.min(1, (h.precipitation[i] || 0) / 2); // 2 mm en una hora
  return 100 * energia * (0.4 + 0.25 * cizalla + 0.35 * disparador);
}

// Diferencia entre el viento a 10 m y a unos 5.500 m (500 hPa), en m/s
function diferenciaViento(h, i) {
  const v1 = h.wind_speed_10m[i], d1 = h.wind_direction_10m[i];
  const v2 = h.wind_speed_500hPa[i], d2 = h.wind_direction_500hPa[i];
  if (v1 == null || v2 == null || d1 == null || d2 == null) return 0;
  const r = Math.PI / 180;
  const dx = v2 * Math.sin(d2 * r) - v1 * Math.sin(d1 * r);
  const dy = v2 * Math.cos(d2 * r) - v1 * Math.cos(d1 * r);
  return Math.hypot(dx, dy) / 3.6; // de km/h a m/s
}

function nivelTormenta(v) {
  return v < 15 ? "Muy bajo" : v < 35 ? "Bajo" : v < 60 ? "Moderado" : v < 80 ? "Alto" : "Muy alto";
}

// RAYOS PREVISTOS por hora, cada 100 km² (un cuadrado de 10 km de lado).
// Es una estimación nuestra con una fórmula publicada por científicos:
//     rayos = 1,3e-11 x CAPE x lluvia      (Romps y otros, revista Science, 2014)
// La idea: la energía del aire (CAPE) multiplicada por el agua que cae da la
// potencia de la tormenta, y una parte pequeña de esa potencia se vuelve rayos.
// Se ajustó con rayos que llegan al suelo en Estados Unidos. Sobre el mar suele dar de más.
function rayosPrevistos(h, i) {
  const lluvia = h.precipitation[i]; // mm caídos en la última hora
  if (lluvia == null || h.cape[i] == null) return null;
  // La tormenta gasta la energía, por eso miramos también la hora anterior
  const cape = Math.max(h.cape[i], (i > 0 && h.cape[i - 1]) || 0);
  // 1,3e-11 por m² y por segundo equivale a 0,0013 cada 100 km² y por hora
  return 0.0013 * cape * lluvia;
}

function nivelRayos(v) {
  return v < 0.3 ? "Casi nulo" : v < 2 ? "Aislados" : v < 8 ? "Algunos" : v < 20 ? "Frecuentes" : "Muchos";
}

// De dónde sale cada dato. Se muestra debajo de la leyenda y en "Fuentes de los datos".
const OPEN_METEO = { texto: "pronóstico de Open-Meteo, que reúne modelos de servicios meteorológicos de varios países", enlace: "https://open-meteo.com/en/docs" };

const PROPIO = { texto: "cálculo propio con datos de Open-Meteo", enlace: "https://open-meteo.com/en/docs" };

window.CAPAS = {
  caza: {
    grupo: "Tormentas",
    nombre: "Puntaje de caza", rotulo: "de 0 a 10", unidad: "/10", decimales: 0, minimo: 0, maximo: 10,
    valor: Caza.puntaje, nivel: Caza.nivel, fuente: PROPIO,
    explica: "Junta los ingredientes de una tormenta: energía, humedad, cizalladura y algo que la dispare. Baja si hay una tapa que la frena y también de noche, cuando no se ve venir. Cuanto más alto es el puntaje, más interesante es la tormenta y también más peligrosa. Es un cálculo nuestro, no una alerta: las alertas oficiales siempre mandan."
  },
  cape: {
    grupo: "Tormentas",
    nombre: "Energía (CAPE)", unidad: "J/kg", decimales: 0, minimo: 0,
    valor: (h, i) => h.cape[i], fuente: OPEN_METEO,
    explica: "Es el combustible de la tormenta: cuánta energía gana una burbuja de aire al subir. Con menos de 300 casi no pasa nada, con 1.000 ya puede haber tormentas y con más de 2.500 pueden ser violentas. Mucha energía sola no alcanza: hace falta algo que la dispare."
  },
  tapa: {
    grupo: "Tormentas",
    nombre: "Tapa (CIN)", unidad: "J/kg", decimales: 0, minimo: 0,
    valor: (h, i) => h.convective_inhibition[i] == null ? null : Math.abs(h.convective_inhibition[i]), fuente: OPEN_METEO,
    explica: "Una capa de aire cálido en altura funciona como la tapa de una olla: no deja subir al aire de abajo. Si es muy fuerte, no hay tormenta. Si es mediana, la energía se acumula durante horas y, cuando la tapa se rompe, la tormenta puede ser explosiva."
  },
  rocio: {
    grupo: "Tormentas",
    nombre: "Humedad (punto de rocío)", unidad: "°C", decimales: 0,
    valor: (h, i) => h.dew_point_2m[i], fuente: OPEN_METEO,
    explica: "Es la temperatura a la que el vapor del aire se vuelve agua. Cuanto más alto, más vapor hay. Con más de 15 °C el aire se siente pegajoso y las tormentas tienen mucha agua disponible. Buscá los bordes entre aire húmedo y seco: ahí suelen nacer."
  },
  cizalla: {
    grupo: "Tormentas",
    nombre: "Cizalladura", unidad: "m/s", decimales: 0, minimo: 0,
    valor: (h, i) => h.wind_speed_500hPa[i] == null ? null : diferenciaViento(h, i), fuente: PROPIO,
    explica: "Cuánto cambia el viento entre el suelo y unos 5.500 metros de altura. Con poca, la lluvia cae sobre el aire que sube y la tormenta se apaga sola. Con más de 15 o 20 m/s, la tormenta se inclina, dura horas y puede empezar a girar. En zonas de montaña este cálculo no es confiable."
  },
  temperatura: {
    grupo: "El tiempo",
    nombre: "Temperatura", unidad: "°C", decimales: 0,
    fuente: OPEN_METEO,
    valor: (h, i) => h.temperature_2m[i],
    explica: "Es la temperatura del aire a 2 metros del suelo y a la sombra. Buscá dónde los colores cambian de golpe: ahí suele haber un frente, el borde entre una masa de aire frío y una de aire cálido."
  },
  lluvia: {
    grupo: "El tiempo",
    nombre: "Precipitaciones", unidad: "mm/h", decimales: 1, barras: true, minimo: 0,
    fuente: OPEN_METEO,
    valor: (h, i) => h.precipitation[i],
    explica: "Un milímetro es un litro de agua por metro cuadrado. Menos de 1 mm por hora es llovizna; más de 10 ya es un chaparrón fuerte. El modelo acierta mejor si va a llover que cuánto y dónde exactamente."
  },
  nubes: {
    grupo: "El tiempo",
    nombre: "Nubosidad", unidad: "%", decimales: 0, minimo: 0, maximo: 100,
    fuente: OPEN_METEO,
    valor: (h, i) => h.cloud_cover[i],
    explica: "Qué parte del cielo está tapada. De noche las nubes funcionan como una frazada: con cielo despejado el suelo pierde calor y la mañana amanece más fría."
  },
  presion: {
    grupo: "El tiempo",
    nombre: "Presión", unidad: "hPa", decimales: 0,
    fuente: OPEN_METEO,
    valor: (h, i) => h.pressure_msl[i],
    explica: "Es el peso del aire, corregido como si todos estuviéramos al nivel del mar. Lo normal es 1013 hPa. En las bajas el aire sube y forma nubes; en las altas baja y despeja. Si la presión cae rápido, se acerca un cambio."
  },
  viento: {
    grupo: "El tiempo",
    nombre: "Viento", unidad: "km/h", decimales: 0, minimo: 0,
    fuente: OPEN_METEO,
    valor: (h, i) => h.wind_speed_10m[i],
    explica: "Velocidad media a 10 metros de altura. Las flechas muestran hacia dónde va, pero el viento se nombra por el lugar de donde viene. En el hemisferio sur gira alrededor de las bajas como las agujas del reloj; en el norte, al revés."
  },
  tormenta: {
    grupo: "Tormentas",
    nombre: "Riesgo de tormenta", rotulo: "índice de 0 a 100", unidad: "/100", decimales: 0, minimo: 0, maximo: 100,
    valor: indiceTormenta, nivel: nivelTormenta,
    fuente: { texto: "cálculo propio con datos de Open-Meteo (CAPE, viento y lluvia)", enlace: "https://open-meteo.com/en/docs" },
    explica: "Un índice propio que combina la energía del aire (CAPE), el cambio del viento con la altura y la lluvia prevista. No es una probabilidad ni una alerta: para decidir algo importante, mirá siempre el servicio meteorológico oficial."
  },
  rayos: {
    grupo: "Tormentas",
    nombre: "Rayos previstos", unidad: "por hora cada 100 km²", decimales: 1, minimo: 0,
    valor: rayosPrevistos, nivel: nivelRayos,
    fuente: { texto: "estimación propia con datos de Open-Meteo y la fórmula de Romps y otros (Science, 2014)", enlace: "https://escholarship.org/uc/item/0x75w0pj" },
    explica: "Cuántos rayos podrían caer en una hora dentro de un cuadrado de 10 km de lado. Se estima multiplicando la energía del aire (CAPE) por la lluvia prevista. No es el mismo cálculo que usa Windy, así que pueden no coincidir, y sobre el mar suele dar de más. No sirve para decidir si estás a salvo: si oís un trueno, entrá a un edificio o a un auto cerrado."
  },
  rayosMes: {
    grupo: "Historia",
    nombre: "Rayos: promedio del mes", unidad: "por mes cada 100 km²", decimales: 1, minimo: 0,
    historica: true, // no es un pronóstico: es el promedio de muchos años
    fuente: { texto: "WGLC, de Kaplan y Lau, con rayos detectados por la red WWLLN entre 2010 y 2025", enlace: "https://doi.org/10.5281/zenodo.20277101" },
    explica: "Cuántos rayos caen por mes, en promedio, dentro de un cuadrado de 10 km de lado. No es un pronóstico: sirve para saber qué zonas son las más eléctricas y en qué época. Buscá el lago de Maracaibo, en Venezuela, uno de los lugares con más rayos del planeta."
  },
  radar: {
    grupo: "En vivo ahora", vivo: true,
    nombre: "Radar de lluvia",
    fuente: { texto: "Weather data by RainViewer", enlace: "https://www.rainviewer.com/" },
    leyenda: "Celeste y azul: lluvia débil o moderada. Amarillo, naranja y rojo: fuerte, a veces con granizo. En gris, zonas sin radar.",
    explica: "Es lo que está pasando de verdad, no un pronóstico. El radar manda una onda y escucha el eco que devuelven las gotas y el granizo. Mirá las últimas dos horas para ver hacia dónde se mueve cada tormenta. Lo que se ve tiene unos minutos de atraso."
  },
  satelite: {
    grupo: "En vivo ahora", vivo: true,
    nombre: "Satélite",
    fuente: null, // cambia según la región: ver SATELITES en vivo.js
    explica: "Imagen infrarroja: mide la temperatura de la parte de arriba de las nubes, de día y de noche. Las nubes más altas y frías son las que se destacan más, y suelen ser las de tormenta. Buscá manchas redondas que crecen rápido."
  }
};
