// ============================================================
//  EN VIVO: radar de lluvia, satélite y alertas oficiales.
//  Son imágenes ya hechas por otros servicios: no gastan consultas de Open-Meteo.
// ============================================================
window.Vivo = (function () {
  const NASA = nombre => ({ texto: "NASA GIBS, satélite " + nombre, enlace: "https://www.earthdata.nasa.gov/gibs" });
  const gibs = capa => () => L.tileLayer("https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/" + capa + "/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png",
    { pane: "colores", maxNativeZoom: 6, opacity: 0.75 });
  const meteosat = capa => () => L.tileLayer.wms("https://view.eumetsat.int/geoserver/wms",
    { layers: capa, format: "image/png", transparent: true, pane: "colores", opacity: 0.75 });

  // Cada satélite está quieto sobre un lugar del ecuador. Se usa el que mejor ve cada zona,
  // según la longitud del centro del mapa: [desde, hasta, fuente, capa]
  const SATELITES = [
    [-180, -106, NASA("GOES-West"), gibs("GOES-West_ABI_Band13_Clean_Infrared")],
    [-106, -37, NASA("GOES-East"), gibs("GOES-East_ABI_Band13_Clean_Infrared")],
    [-37, 25, { texto: "EUMETSAT, satélite Meteosat", enlace: "https://view.eumetsat.int/" }, meteosat("msg_fes:ir108")],
    [25, 93, { texto: "EUMETSAT, satélite Meteosat del océano Índico", enlace: "https://view.eumetsat.int/" }, meteosat("msg_iodc:ir108")],
    [93, 180, NASA("Himawari"), gibs("Himawari_AHI_Band13_Clean_Infrared")]
  ];
  function satelite(lon) {
    lon = ((lon + 180) % 360 + 360) % 360 - 180;
    const s = SATELITES.find(x => lon >= x[0] && lon <= x[1]);
    return { fuente: s[2], crear: s[3] };
  }

  // Radar: las últimas dos horas. Usamos una imagen cada 20 minutos, porque el
  // servicio gratuito acepta hasta 100 pedidos por minuto.
  async function radar() {
    const r = await fetch("https://api.rainviewer.com/public/weather-maps.json");
    if (!r.ok) throw new Error("radar");
    const d = await r.json(), cuadros = d.radar.past.filter((x, i, l) => (l.length - 1 - i) % 2 === 0);
    if (!cuadros.length) throw new Error("radar");
    const op = { pane: "colores", tileSize: 512, zoomOffset: -1, maxNativeZoom: 7 };
    return {
      horas: cuadros.map(x => x.time),
      capas: cuadros.map(x => L.tileLayer(d.host + x.path + "/512/{z}/{x}/{y}/2/1_1.png", Object.assign({ opacity: 0 }, op))),
      sinRadar: L.tileLayer(d.host + "/v2/coverage/0/512/{z}/{x}/{y}/0/0_0.png", Object.assign({ opacity: 0.3 }, op))
    };
  }

  // Alertas oficiales. Estados Unidos deja leerlas directo desde la página;
  // para el resto del mundo se enlaza la lista de la Organización Meteorológica Mundial.
  async function alertas(lat, lon) {
    if (lat < 13 || lat > 72 || (lon > -64 && lon < 144)) return null;
    const punto = lat.toFixed(3) + "," + lon.toFixed(3);
    try {
      const p = await fetch("https://api.weather.gov/points/" + punto);
      if (!p.ok) return null; // no es Estados Unidos
      const r = await fetch("https://api.weather.gov/alerts/active?point=" + punto);
      if (!r.ok) return null;
      return (await r.json()).features.map(f => f.properties.event);
    } catch (e) { return null; }
  }

  return { satelite, radar, alertas };
})();
