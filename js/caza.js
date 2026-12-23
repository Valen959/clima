// ============================================================
//  CAZA DE TORMENTAS: el puntaje de 0 a 10 y sus ingredientes.
//  Los números se pueden cambiar: probá y mirá qué pasa en el mapa.
//  "h" son los datos de un lugar y "i" es el número de hora.
// ============================================================
window.Caza = (function () {
  const entre = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a))); // 0 en a, 1 en b

  // Altura del sol en grados. Negativa = de noche. Fórmula aproximada.
  function alturaSol(segundos, lat, lon) {
    const r = Math.PI / 180, f = new Date(segundos * 1000);
    const dia = (Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()) - Date.UTC(f.getUTCFullYear(), 0, 1)) / 864e5;
    const declinacion = -23.44 * Math.cos(2 * Math.PI * (dia + 11) / 365.25) * r;
    const hora = ((f.getUTCHours() + f.getUTCMinutes() / 60) * 15 + lon - 180) * r;
    return Math.asin(Math.sin(lat * r) * Math.sin(declinacion) + Math.cos(lat * r) * Math.cos(declinacion) * Math.cos(hora)) / r;
  }

  // Cada ingrediente va de 0 (falta) a 1 (sobra)
  function ingredientes(h, i) {
    const cape = h.cape[i];
    if (cape == null) return null;
    const cin = Math.abs(h.convective_inhibition[i] || 0);
    const rocio = h.dew_point_2m[i];
    const cizalla = diferenciaViento(h, i);
    // Lluvia prevista en esta hora y las dos siguientes: la pista de que algo la dispara
    const lluvia = Math.max(h.precipitation[i] || 0, h.precipitation[i + 1] || 0, h.precipitation[i + 2] || 0);
    const disparador = entre(lluvia, 0, 1);
    return {
      cape, cin, rocio, cizalla, lluvia,
      energia: Math.min(1, Math.sqrt(cape / 2500)),
      humedad: rocio == null ? 1 : entre(rocio, 5, 16),
      viento: entre(cizalla, 5, 20),
      disparador,
      // La "tapa" frena la tormenta, salvo que el modelo ya prevea lluvia: entonces se rompió
      tapaAbierta: Math.max(1 - 0.7 * entre(cin, 50, 200), disparador),
      deDia: alturaSol(h.time[i] - 1800, h.lat, h.lon) > 0
    };
  }

  // PUNTAJE DE CAZA (0 a 10). Es una fórmula nuestra: no es una probabilidad ni una alerta.
  function puntaje(h, i) {
    const g = ingredientes(h, i);
    if (!g) return null;
    return 10 * g.energia
      * (0.35 + 0.3 * g.viento + 0.35 * g.disparador)
      * g.tapaAbierta
      * (0.6 + 0.4 * g.humedad)
      * (g.deDia ? 1 : 0.5); // de noche no se ve venir la tormenta: vale la mitad
  }

  function nivel(v) {
    return v < 1.5 ? "Nada por ahora" : v < 3.5 ? "Poco" : v < 5.5 ? "Interesante" : v < 7.5 ? "Muy bueno" : "Extremo";
  }

  // La mejor hora entre varias
  function mejor(h, horas) {
    let m = { i: horas[0], v: -1 };
    for (const i of horas) { const v = puntaje(h, i); if (v != null && v > m.v) m = { i, v }; }
    return m;
  }

  const n = (v, d) => v.toLocaleString("es", { maximumFractionDigits: d || 0 });
  const paso = (v, si, medio, no) => v >= 0.66 ? ["A favor", si] : v >= 0.33 ? ["A medias", medio] : ["En contra", no];

  // El porqué del puntaje, en palabras: [nombre, valor, estado, explicación]
  function porque(h, i) {
    const g = ingredientes(h, i);
    if (!g) return [];
    return [
      ["Energía", n(g.cape) + " J/kg", ...paso(g.energia, "Hay mucho combustible para que el aire suba.", "Alcanza para tormentas comunes.", "El aire casi no tiene fuerza para subir.")],
      ["Humedad", g.rocio == null ? "–" : "rocío " + n(g.rocio) + " °C", ...paso(g.humedad, "El aire está cargado de vapor.", "Hay algo de vapor.", "El aire está seco.")],
      ["Tapa", n(g.cin) + " J/kg", ...paso(g.tapaAbierta, g.cin > 50 ? "Hay una tapa, pero se prevé que se rompa." : "Casi nada frena al aire que sube.", "Frena un poco: puede demorar la tormenta.", "Una capa cálida arriba frena las tormentas.")],
      ["Cizalladura", n(g.cizalla) + " m/s", ...paso(g.viento, "El viento cambia mucho con la altura: pueden organizarse y durar.", "Pueden durar un poco más que una tormenta común.", "Si se forman, durarían poco.")],
      ["Disparador", n(g.lluvia, 1) + " mm/h", ...paso(g.disparador, "El modelo prevé lluvia en las próximas horas.", "El modelo duda: llueve poco.", "El modelo no prevé que arranque la lluvia.")],
      ["Luz", g.deDia ? "de día" : "de noche", g.deDia ? "A favor" : "En contra", g.deDia ? "Se puede ver venir la tormenta." : "No se ve venir: es más peligroso."]
    ];
  }

  // Hacia dónde irían las tormentas: el promedio del viento a 1.500, 3.000 y 5.500 m
  function movimiento(h, i) {
    const r = Math.PI / 180; let x = 0, y = 0, k = 0;
    for (const p of ["850hPa", "700hPa", "500hPa"]) {
      const v = h["wind_speed_" + p] && h["wind_speed_" + p][i], d = h["wind_direction_" + p] && h["wind_direction_" + p][i];
      if (v == null || d == null) continue;
      x -= v * Math.sin(d * r); y -= v * Math.cos(d * r); k++; // "menos" porque el viento se nombra por su origen
    }
    if (!k) return null;
    return { kmh: Math.hypot(x, y) / k, hacia: (Math.atan2(x, y) / r + 360) % 360 };
  }

  // Distancia en km y dirección en grados entre dos lugares
  function distancia(a, b) {
    const r = Math.PI / 180, dl = (b.lon - a.lon) * r, p = a.lat * r, q = b.lat * r;
    const km = 6371 * Math.acos(Math.min(1, Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(dl)));
    const g = Math.atan2(Math.sin(dl) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(dl)) / r;
    return { km, grados: (g + 360) % 360 };
  }

  // El lugar al que se llega saliendo de "a" y andando tantos km en una dirección
  function destino(a, km, grados) {
    const r = Math.PI / 180, d = km / 6371, p = a.lat * r, g = grados * r;
    const lat = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(g));
    const lon = a.lon * r + Math.atan2(Math.sin(g) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(lat));
    return { lat: lat / r, lon: lon / r };
  }

  return { ingredientes, puntaje, nivel, mejor, porque, movimiento, distancia, destino };
})();
