// ============================================================
//  DATOS: pide el pronóstico a Open-Meteo y busca ciudades.
// ============================================================
window.Clima = (function () {
  const PRONOSTICO = "https://api.open-meteo.com/v1/forecast";
  const BUSCADOR = "https://geocoding-api.open-meteo.com/v1/search";
  // Son 10 variables: con más de 10, cada lugar gasta más de una consulta.
  const VARIABLES = ["temperature_2m", "precipitation", "cloud_cover", "pressure_msl",
    "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "cape",
    "wind_speed_500hPa", "wind_direction_500hPa"];
  const UNA_HORA = 3600 * 1000;
  const guardados = new Map(); // evita pedir dos veces lo mismo

  async function pedir(url, consultas) {
    const previo = guardados.get(url);
    if (previo && Date.now() - previo.cuando < UNA_HORA) return previo.datos;
    let r;
    try { r = await fetch(url); }
    catch (e) { throw new Error("No se pudo conectar con el servicio del clima. Revisá la conexión a internet."); }
    if (r.status === 429) {
      const motivo = await r.text();
      throw new Error("Se alcanzó el límite gratuito de consultas. " + (/daily/i.test(motivo) ? "Probá de nuevo mañana." : /hour/i.test(motivo) ? "Probá de nuevo en una hora." : "Esperá un minuto y probá de nuevo."));
    }
    if (!r.ok) throw new Error("El servicio del clima respondió con un error (" + r.status + ").");
    const datos = await r.json();
    guardados.set(url, { cuando: Date.now(), datos });
    contar(consultas);
    return datos;
  }

  // Cuenta aproximada de consultas de hoy (el límite se reinicia cada día)
  function usadas() {
    try {
      const c = JSON.parse(localStorage.getItem("consultas") || "{}");
      return c.dia === new Date().toISOString().slice(0, 10) ? c.n : 0;
    } catch (e) { return 0; }
  }
  function contar(n) {
    try { localStorage.setItem("consultas", JSON.stringify({ dia: new Date().toISOString().slice(0, 10), n: usadas() + n })); } catch (e) {}
  }

  function direccion(lats, lons, zona) {
    return PRONOSTICO + "?latitude=" + lats.join(",") + "&longitude=" + lons.join(",") +
      "&hourly=" + VARIABLES.join(",") + "&forecast_days=" + CONFIG.dias +
      "&timeformat=unixtime&timezone=" + zona;
  }

  // Pronóstico exacto de un lugar, en su propia hora local
  function lugar(lat, lon) {
    return pedir(direccion([lat.toFixed(3)], [lon.toFixed(3)], "auto"), 1);
  }

  // Pronóstico de muchos puntos a la vez, para pintar el mapa
  async function grilla(puntos) {
    const lats = puntos.map(p => p.lat.toFixed(2));
    const lons = puntos.map(p => ((((p.lon + 180) % 360) + 360) % 360 - 180).toFixed(2));
    const d = await pedir(direccion(lats, lons, "GMT"), puntos.length);
    return Array.isArray(d) ? d : [d];
  }

  const simple = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  // Busca primero en la lista incluida (funciona sin internet)...
  function buscarCerca(texto) {
    const q = simple(texto);
    return GEO.ciudades.filter(c => simple(c[0]).startsWith(q)).slice(0, 5)
      .map(c => ({ nombre: c[0], detalle: [c[2], c[1]].filter(Boolean).join(", "), lat: c[3], lon: c[4] }));
  }
  // ...y después en el buscador mundial, que conoce hasta pueblos chicos.
  async function buscarMundo(texto) {
    const r = await fetch(BUSCADOR + "?count=8&language=es&format=json&name=" + encodeURIComponent(texto));
    if (!r.ok) throw new Error("buscador");
    return ((await r.json()).results || []).map(c => ({
      nombre: c.name, detalle: [c.admin1, c.country].filter(Boolean).join(", "), lat: c.latitude, lon: c.longitude
    }));
  }

  return { lugar, grilla, buscarCerca, buscarMundo, usadas };
})();
