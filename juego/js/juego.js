// ============================================================
//  EL JUEGO: las pantallas, el manejo, la cámara y el puntaje.
// ============================================================
window.Juego = (function () {
  const $ = id => document.getElementById(id), A = AJUSTES, KM = Tormentas.KM, T3 = THREE;
  const crear = (tag, texto, clase) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (clase) e.className = clase; return e; };
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const n = (v, d) => v.toLocaleString("es", { maximumFractionDigits: d || 0 });
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const reloj = (exp, min) => { const d = new Date((exp.inicio + min * 60 + exp.horaLocal * 3600) * 1000); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  const fecha = exp => new Date((exp.inicio + exp.horaLocal * 3600) * 1000).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const RUMBOS = ["norte", "noreste", "este", "sudeste", "sur", "sudoeste", "oeste", "noroeste"];
  const rumbo = (x, z) => RUMBOS[Math.round(Math.atan2(x, -z) / Math.PI * 4 + 8) % 8];

  let exp = null, zona = null, iz = -1, equipo = [], tipoAuto = A.vehiculos[1], partida = null, tor = null, pantallaActual = "menu";

  function ir(p) {
    pantallaActual = p;
    for (const id of ["menu", "plan", "garaje", "fin"]) $(id).hidden = id !== p;
    $("hud").hidden = p !== "jugar";
    if (p !== "jugar" && p !== "fin") $(p).scrollTop = 0;
  }

  // ---------- Menú ----------
  function menu() {
    $("expediciones").replaceChildren(...EXPEDICIONES.map(e => {
      const b = crear("button"), r = leer("record-" + e.id), s = crear("span", "★".repeat(e.dificultad) + "☆".repeat(3 - e.dificultad), "estrellas");
      s.setAttribute("aria-label", "Dificultad " + e.dificultad + " de 3");
      b.type = "button"; b.append(crear("strong", e.nombre), crear("small", fecha(e)), s); if (r != null) b.append(crear("small", "Tu récord: " + r + " de 100"));
      b.onclick = () => abrirPlan(e); return b;
    }));
    ir("menu");
  }

  // ---------- Jugar con el pronóstico de hoy ----------
  const VARS = ["temperature_2m", "precipitation", "cape", "convective_inhibition", "dew_point_2m", "wind_speed_10m", "wind_direction_10m", "wind_speed_500hPa", "wind_direction_500hPa", "wind_speed_700hPa", "wind_direction_700hPa", "wind_speed_850hPa", "wind_direction_850hPa"];
  const simple = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const nombreCiudad = c => c[0] + ", " + c[1];

  async function hoy(texto) {
    const q = simple(texto.split(",")[0]), pais = simple(texto.split(",")[1] || "");
    const c = GEO.ciudades.filter(c => simple(c[0]).startsWith(q) && simple(c[1]).startsWith(pais)).sort((a, b) => (simple(b[0]) === q) - (simple(a[0]) === q) || b[5] - a[5])[0];
    if (!q || !c) throw new Error("No encontré esa ciudad. Probá con otra más grande que quede cerca.");
    const lat = c[3], lon = c[4], paso = .6, cos = Math.max(.2, Math.cos(lat * Math.PI / 180)), puntos = [];
    for (let j = 2; j >= -2; j--) for (let i = -2; i <= 2; i++) puntos.push({ lat: lat + j * paso, lon: lon + i * paso });
    const clave = "hoy-" + lat.toFixed(1) + "," + lon.toFixed(1), previo = leer(clave);
    let datos = previo && Date.now() - previo.cuando < 3600e3 ? previo.datos : null;
    if (!datos) {
      let r;
      try { r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + puntos.map(p => p.lat.toFixed(2)) + "&longitude=" + puntos.map(p => ((p.lon + 540) % 360 - 180).toFixed(2)) + "&hourly=" + VARS + "&forecast_days=3&timeformat=unixtime&timezone=auto"); }
      catch (e) { throw new Error("No hay conexión con el pronóstico. Las expediciones reales funcionan igual."); }
      if (r.status === 429) throw new Error("Se gastó el límite gratuito de consultas de hoy. Mientras tanto, jugá una expedición real.");
      if (!r.ok) throw new Error("El pronóstico respondió con un error. Probá en un rato.");
      datos = (await r.json()).map(d => ({ h: d.hourly, desfase: d.utc_offset_seconds }));
      guardar(clave, { cuando: Date.now(), datos });
    }
    datos.forEach((d, k) => { d.h.lat = puntos[k].lat; d.h.lon = puntos[k].lon; });
    // La mejor hora para salir, de día, en las próximas 48 horas
    const t = datos[0].h.time, ahora = Date.now() / 1000; let mejor = -1, i0 = 0;
    for (let i = 0; i < t.length - 8; i++) {
      if (t[i] < ahora - 3600 || t[i] > ahora + 48 * 3600) continue;
      const v = datos.map(d => Caza.puntaje(d.h, i + 1) || 0).sort((a, b) => b - a), s = v[0] + v[1] + v[2];
      if (s > mejor) { mejor = s; i0 = i; }
    }
    const horas = 4, corte = a => a.slice(i0, i0 + horas + 3);
    for (const d of datos) for (const k of Object.keys(d.h)) if (Array.isArray(d.h[k])) d.h[k] = corte(d.h[k]);
    const puntaje = h => Math.max(...[0, 1, 2, 3].map(i => Caza.puntaje(h, i) || 0));
    const orden = datos.map((d, k) => ({ h: d.h, p: puntaje(d.h), p0: puntos[k] })).sort((a, b) => b.p - a.p);
    const elegidas = [];
    for (const z of [...orden.slice(0, 8), orden[12], orden[18], orden[24]]) if (z && elegidas.length < 6 && elegidas.every(e => Caza.distancia(e.p0, z.p0).km > 70)) elegidas.push(z);
    const cercana = p => { let m = null, d = 60; for (const g of GEO.ciudades) { if (Math.abs(g[3] - p.lat) > .6) continue; const x = Caza.distancia(p, { lat: g[3], lon: g[4] }).km; if (x < d) { d = x; m = g[0]; } } if (m) return m; const a = Caza.distancia({ lat, lon }, p); return Math.round(a.km / 10) * 10 + " km al " + RUMBOS[Math.round(a.grados / 45) % 8]; };
    const capa = (f, d) => [0, 1, 2, 3, 4, 5, 6].flatMap(i => datos.map(x => +(f(x.h, i) || 0).toFixed(d || 0)));
    return {
      id: "hoy", nombre: "Alrededor de " + c[0], inicio: datos[0].h.time[0], horaLocal: datos[0].desfase / 3600, horas,
      limites: [lat - 1.5, lat + 1.5, lon - 1.5 / cos, lon + 1.5 / cos], paisaje: Math.abs(lat) < 30 ? "verde" : Math.abs(lat) > 45 ? "trigo" : "pampa",
      zonas: elegidas.map(z => ({ nombre: cercana(z.p0), region: c[1], lat: z.p0.lat, lon: z.p0.lon, sale: 0, h: z.h })),
      grilla: { filas: 5, columnas: 5, norte: lat + 1.2, oeste: lon - 1.2, paso, cape: capa((h, i) => h.cape[i]), cizalla: capa((h, i) => diferenciaViento(h, i)), tapa: capa((h, i) => Math.abs(h.convective_inhibition[i] || 0)), rocio: capa((h, i) => h.dew_point_2m[i]), lluvia: capa((h, i) => h.precipitation[i], 1) }
    };
  }

  // ---------- Plan: elegir dónde pararse ----------
  const CAPAS_PLAN = [
    ["cape", "Energía", "J/kg", "El combustible de la tormenta: cuánto quiere subir el aire. Más de 1.000 ya es interesante."],
    ["cizalla", "Cizalladura", "m/s", "Cuánto cambia el viento con la altura. Con más de 15, las tormentas duran y pueden girar."],
    ["tapa", "Tapa", "J/kg", "Una capa de aire cálido que frena las tormentas. Si es grande, puede que no arranque nada."],
    ["rocio", "Humedad", "°C de rocío", "El vapor que alimenta la nube. Con rocío de más de 16 °C el aire está muy cargado."],
    ["lluvia", "Lluvia prevista", "mm/h", "Dónde cree el modelo que va a llover. Es una pista, y a veces le erra por muchos kilómetros."]
  ];
  let capaPlan = "cape";
  function mezcla(paradas, v) {
    const rgba = c => [1, 3, 5, 7].map(i => i < c.length ? parseInt(c.slice(i, i + 2), 16) : 255);
    if (v <= paradas[0][0]) return rgba(paradas[0][1]);
    for (let i = 1; i < paradas.length; i++) if (v <= paradas[i][0]) { const a = rgba(paradas[i - 1][1]), b = rgba(paradas[i][1]), k = (v - paradas[i - 1][0]) / (paradas[i][0] - paradas[i - 1][0]); return a.map((x, j) => x + (b[j] - x) * k); }
    return rgba(paradas[paradas.length - 1][1]);
  }
  // Del mapa a la pantalla
  function proyeccion(c) {
    const [a, b, o, e] = exp.limites, cos = Math.cos((a + b) / 2 * Math.PI / 180), k = Math.min(c.width / ((e - o) * cos), c.height / (b - a));
    const x0 = (c.width - (e - o) * cos * k) / 2, y0 = (c.height - (b - a) * k) / 2;
    return (lat, lon) => [x0 + (lon - o) * cos * k, y0 + (b - lat) * k];
  }
  function dibujarPlan() {
    const c = $("mapaPlan"), x = c.getContext("2d"), P = proyeccion(c), g = exp.grilla, hora = +$("cursorPlan").value, [a, b, o, e] = exp.limites;
    const chico = document.createElement("canvas"); chico.width = g.columnas; chico.height = g.filas;
    const cx = chico.getContext("2d"), im = cx.createImageData(g.columnas, g.filas);
    for (let k = 0; k < g.filas * g.columnas; k++) im.data.set(mezcla(CONFIG.colores[capaPlan], g[capaPlan][hora * g.filas * g.columnas + k]), k * 4);
    cx.putImageData(im, 0, 0);
    x.clearRect(0, 0, c.width, c.height); const [x0, y0] = P(b, o), [x1, y1] = P(a, e);
    x.save(); x.beginPath(); x.rect(x0, y0, x1 - x0, y1 - y0); x.clip(); x.fillStyle = "#e9eee6"; x.fillRect(x0, y0, x1 - x0, y1 - y0);
    const [gx, gy] = P(g.norte + g.paso / 2, g.oeste - g.paso / 2), [hx, hy] = P(g.norte - g.paso * (g.filas - .5), g.oeste + g.paso * (g.columnas - .5));
    x.imageSmoothingQuality = "high"; x.globalAlpha = .82; x.drawImage(chico, gx, gy, hx - gx, hy - gy); x.globalAlpha = 1;
    for (const [lineas, ancho] of [[GEO.provincias, 1], [GEO.paises, 2.5]]) {
      x.strokeStyle = "#3d4c6088"; x.lineWidth = ancho; x.beginPath();
      for (const l of lineas) { if (!l.some(p => p[0] > a - 1 && p[0] < b + 1 && p[1] > o - 1 && p[1] < e + 1)) continue; l.forEach((p, i) => { const [px, py] = P(p[0], p[1]); i ? x.lineTo(px, py) : x.moveTo(px, py); }); }
      x.stroke();
    }
    x.font = "600 24px sans-serif"; x.textBaseline = "middle"; x.textAlign = "center";
    exp.zonas.forEach((z, i) => {
      const [px, py] = P(z.lat, z.lon);
      x.beginPath(); x.arc(px, py, i === iz ? 25 : 20, 0, 7); x.fillStyle = i === iz ? "#ffc83d" : "#16243a"; x.fill(); x.lineWidth = 3; x.strokeStyle = "#fff"; x.stroke();
      x.fillStyle = i === iz ? "#16243a" : "#fff"; x.fillText(i + 1, px, py + 1);
      x.lineWidth = 5; x.strokeStyle = "#fff"; x.strokeText(z.nombre, px, py + 40); x.fillStyle = "#16243a"; x.fillText(z.nombre, px, py + 40);
    });
    x.restore();
    const info = CAPAS_PLAN.find(q => q[0] === capaPlan), max = Math.max(...g[capaPlan].slice(hora * g.filas * g.columnas, (hora + 1) * g.filas * g.columnas));
    $("horaPlan").textContent = reloj(exp, hora * 60) + " h";
    $("explicaPlan").textContent = info[3] + " Máximo en el mapa a esta hora: " + n(max, capaPlan === "lluvia" ? 1 : 0) + " " + info[2] + ".";
  }
  const puntajeZona = z => Math.max(...[0, 1, 2, 3].map(i => Caza.puntaje(z.h, Math.max(0, Math.round((exp.inicio - z.h.time[0]) / 3600)) + i) || 0));
  function elegirZona(i) {
    iz = i; zona = exp.zonas[i];
    [...$("zonasPlan").children].forEach((b, k) => b.setAttribute("aria-pressed", k === i));
    let h = 0, m = -1; for (let k = 0; k < 4; k++) { const v = Caza.puntaje(zona.h, k) || 0; if (v > m) { m = v; h = k; } }
    const mov = Caza.movimiento(zona.h, h), p = crear("p"), ul = crear("ul");
    p.append(crear("strong", zona.nombre + ", " + zona.region), ": puntaje de caza " + n(m, 1) + " de 10 a las " + reloj(exp, h * 60) + " (" + Caza.nivel(m).toLowerCase() + ")." + (mov ? " Las tormentas irían hacia el " + RUMBOS[Math.round(mov.hacia / 45) % 8] + " a " + n(mov.kmh) + " km/h." : ""));
    ul.append(...Caza.porque(zona.h, h).map(([nombre, valor, estado, texto]) => { const li = crear("li"); li.append(crear("i", estado === "A favor" ? "✓" : estado === "A medias" ? "~" : "✗"), crear("b", nombre + " " + valor), " " + texto); li.title = estado; return li; }));
    $("detalleZona").replaceChildren(p, ul); $("irGaraje").disabled = false; dibujarPlan();
  }
  function abrirPlan(e) {
    exp = e; iz = -1; zona = null;
    $("planTitulo").textContent = e.nombre;
    $("planDetalle").textContent = e.id === "hoy" ? "Pronóstico real para el " + fecha(e) + ". Las tormentas del juego se inventan a partir de estos números." :
      "Es la mañana del " + fecha(e) + ". Este es el pronóstico de ese momento. Elegí dónde esperar las tormentas: el modelo puede equivocarse.";
    $("zonasPlan").replaceChildren(...e.zonas.map((z, i) => { const b = crear("button", (i + 1) + ". " + z.nombre + " · " + n(puntajeZona(z), 1)); b.type = "button"; b.onclick = () => elegirZona(i); return b; }));
    $("detalleZona").replaceChildren(); $("irGaraje").disabled = true; $("cursorPlan").value = 2; ir("plan"); dibujarPlan();
  }

  // ---------- Garaje ----------
  const gasto = () => tipoAuto.precio + equipo.reduce((s, id) => s + A.instrumentos.find(i => i.id === id).precio, 0);
  const ocupado = () => equipo.reduce((s, id) => s + A.instrumentos.find(i => i.id === id).lugares, 0);
  function garaje() {
    equipo = equipo.filter(id => A.instrumentos.some(i => i.id === id));
    while (equipo.length && (gasto() > A.presupuesto || ocupado() > tipoAuto.lugares)) equipo.pop();
    const libre = A.presupuesto - gasto(), lugar = tipoAuto.lugares - ocupado();
    $("saldo").textContent = "Te quedan " + libre + " puntos de " + A.presupuesto + " y " + lugar + " lugares en el vehículo.";
    $("vehiculos").replaceChildren(...A.vehiculos.map(v => {
      const b = crear("button"); b.type = "button"; b.setAttribute("aria-pressed", v === tipoAuto);
      b.append(crear("strong", v.nombre + " · " + v.precio), crear("small", v.texto), crear("small", "Ruta " + v.velocidad + " km/h · Campo " + n(v.campo * 10) + "/10 · Blindaje " + n(v.blindaje * 10) + "/10 · " + v.lugares + " lugares"));
      b.onclick = () => { tipoAuto = v; garaje(); }; return b;
    }));
    $("instrumentos").replaceChildren(...A.instrumentos.map(i => {
      const b = crear("button"), puesto = equipo.includes(i.id), falta = i.necesita && !equipo.includes(i.necesita);
      b.type = "button"; b.setAttribute("aria-pressed", puesto); b.disabled = !puesto && (i.precio > libre || i.lugares > lugar || falta);
      b.append(crear("strong", i.nombre + " · " + i.precio), crear("small", i.texto), crear("small", i.lugares + (i.lugares > 1 ? " lugares" : " lugar")));
      b.onclick = () => { if (puesto) equipo = equipo.filter(q => q !== i.id && A.instrumentos.find(w => w.id === q).necesita !== i.id); else equipo.push(i.id); garaje(); };
      return b;
    }));
    ir("garaje");
  }

  // ---------- Empezar ----------
  const teclas = {}; let listo3D = false, foco = null;
  const lleva = id => equipo.includes(id);
  function salir() {
    if (!listo3D) {
      try { Mundo.iniciar($("vista")); listo3D = true; } catch (e) { $("saldo").textContent = "Este navegador no puede dibujar el juego en 3D. Probá con Chrome, Edge, Firefox o Safari actualizados."; return; }
    }
    Sonido.iniciar(); tor = Tormentas.crear(exp, zona);
    Mundo.paisaje(exp.paisaje); Mundo.vehiculo(tipoAuto, equipo);
    Mundo.pueblos = GEO.ciudades.filter(c => c[3] > exp.limites[0] && c[3] < exp.limites[1] && c[4] > exp.limites[2] && c[4] < exp.limites[3])
      .map(c => ({ ...tor.aXZ(c[3], c[4]), nombre: c[0], tam: Math.max(0, Math.log10((c[5] || 1000) / 1000)) }));
    const min = exp.zonas[iz].sale, primera = tor.vivas(min + 20, 0, 0)[0];
    // Arranca en un camino, mirando hacia la tormenta más cercana
    partida = {
      min, fin: exp.horas * 60, t: 0, x: 3, z: 40, giro: primera ? Math.atan2(-primera.x, -primera.z) : 0, v: 0, volante: 0, danio: 0, destino: null, ruta: [],
      camara: false, mira: 0, miraV: .14, fotos: [], rapido: false, inmerso: 0, muestras: 0, globo: null, globoUsado: false, globoPuntos: 0, embudo: null, rayo: null,
      ultimoRayo: -9, lluvia: 0, granizo: 0, lista: [], cerca: 1e9, sombra: 0, verde: 0, mensaje: "", hasta: 0, avisos: {}, salto: true, recorrido: 0, t0: min
    };
    foco = null; for (const k in teclas) delete teclas[k];
    camaraFoto(false); $("ultima").hidden = true; $("bGlobo").hidden = !lleva("globo"); $("bGlobo").disabled = false; $("bEsperar").setAttribute("aria-pressed", false);
    ir("jugar"); decir("Manejá con las flechas o tocá el mapa de arriba para ir solo. Buscá la nube más alta.", 9);
  }
  function decir(texto, segundos) { if (!partida) return; partida.mensaje = texto; partida.hasta = partida.t + (segundos || 5); $("mensaje").textContent = texto; }
  const avisar = (clave, texto, s) => { if (partida.avisos[clave]) return; partida.avisos[clave] = true; decir(texto, s || 7); };

  // ---------- Manejo ----------
  const caminoMasCercano = (x, z) => { const dx = Math.abs(x - Math.round(x / 200) * 200), dz = Math.abs(z - Math.round(z / 200) * 200), ax = Math.abs(x - Math.round(x / 800) * 800), az = Math.abs(z - Math.round(z / 800) * 800); return { tierra: Math.min(dx, dz) < 5, asfalto: Math.min(ax, az) < 6 }; };
  // Piloto automático: va por los caminos (primero uno, después el otro)
  function irA(x, z) {
    const p = partida, R = v => Math.round(v / 200) * 200, cx = R(p.x), tz = R(z);
    p.ruta = Math.abs(p.x - cx) < Math.abs(p.z - R(p.z)) ? [{ x: cx, z: p.z }, { x: cx, z: tz }, { x, z: tz }] : [{ x: p.x, z: R(p.z) }, { x: R(x), z: R(p.z) }, { x: R(x), z }];
    p.destino = { x, z }; decir("Piloto automático en marcha. Tocá una flecha para manejar vos.", 4);
  }
  function manejar(dt, horas) {
    const p = partida, v = tipoAuto;
    let gas = (teclas.adelante ? 1 : 0) - (teclas.atras ? 1 : 0), dob = (teclas.der ? 1 : 0) - (teclas.izq ? 1 : 0);
    if (p.camara) { gas = 0; dob = 0; p.v *= Math.exp(-dt * 4); }
    else if (gas || dob) { p.ruta = []; p.destino = null; }
    if (p.ruta.length) {
      const q = p.ruta[0], d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < Math.max(4, p.v * dt * 3)) { p.ruta.shift(); if (!p.ruta.length) { p.destino = null; decir("Llegaste.", 3); } }
      else {
        let dif = Math.atan2(-(q.x - p.x), -(q.z - p.z)) - p.giro; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
        p.giro += limitar(dif, -dt * 4, dt * 4); dob = -limitar(dif * 3, -1, 1); gas = Math.abs(dif) > .6 ? .25 : p.ruta.length === 1 && d < 40 ? .4 : 1;
      }
    }
    const c = caminoMasCercano(p.x, p.z), barro = limitar(p.lluvia * 2, 0, 1);
    let agarre = c.asfalto ? 1 - .15 * barro : c.tierra ? .85 - barro * .5 * (1 - v.campo) : v.campo * (1 - barro * .6 * (1 - v.campo));
    if (p.danio > .7) agarre *= .7;
    const max = v.velocidad / 3.6 * A.velocidadTiempo / 10 * agarre; // unidades por segundo
    const meta = gas > 0 ? max * gas : gas < 0 ? -max * .35 : 0;
    p.v += limitar(meta - p.v, -dt * (gas < 0 || Math.abs(p.v) > Math.abs(meta) ? 40 : 18), dt * 18);
    p.volante += (-dob - p.volante) * Math.min(1, dt * 8);
    if (!p.ruta.length) p.giro -= dob * dt * 1.7 * limitar(p.v / 8, -1, 1);
    // Ayuda: si vas por un camino y no estás doblando, te endereza
    if (!p.ruta.length && !dob && (c.tierra || c.asfalto) && p.v > 4) {
      const recto = Math.round(p.giro / (Math.PI / 2)) * (Math.PI / 2), dif = recto - p.giro;
      if (Math.abs(dif) < .3) {
        p.giro += dif * Math.min(1, dt * 2.5);
        const eje = Math.round(recto / (Math.PI / 2)) % 2 === 0 ? "x" : "z", linea = Math.round(p[eje] / 200) * 200;
        if (Math.abs(p[eje] - linea) < 6) p[eje] += (linea - p[eje]) * Math.min(1, dt * 1.5);
      }
    }
    const paso = p.v * dt * horas;
    p.x -= Math.sin(p.giro) * paso; p.z -= Math.cos(p.giro) * paso; p.recorrido += Math.abs(paso);
    if (!c.tierra && !c.asfalto && barro > .5 && v.campo < .5 && p.v > 2) avisar("barro", "Te estás metiendo en el barro. Volvé a un camino: " + v.nombre.toLowerCase() + " no sirve para el campo.");
    return c;
  }

  // ---------- Cámara ----------
  function camaraFoto(si) {
    const p = partida; if (p) { p.camara = si; if (si) { p.ruta = []; p.destino = null; const c = p.lista[0]; p.mira = c ? Math.atan2(-(c.x - p.x), -(c.z - p.z)) : p.giro; p.miraV = .16; $("zoom").value = 0; } }
    $("visor").hidden = $("bFoto").hidden = $("bZoom").hidden = !si; $("manejo").hidden = si;
    $("bCamara").textContent = si ? "🚗 Volver a manejar" : "📷 Sacar la cámara";
  }
  const fovFoto = () => 62 - $("zoom").value / 100 * (62 - (lleva("reflex") ? 16 : 36));
  const camPos = new T3.Vector3(), camVer = new T3.Vector3(); let primera = true;
  function moverCamara(dt, sacude) {
    const p = partida, c = Mundo.camara, fx = -Math.sin(p.giro), fz = -Math.cos(p.giro), vertical = c.aspect < .8;
    if (p.camara) {
      c.position.set(p.x, Mundo.techoAuto + 1.4, p.z); const mx = -Math.sin(p.mira), mz = -Math.cos(p.mira);
      camVer.set(p.x + mx * Math.cos(p.miraV), c.position.y + Math.sin(p.miraV), p.z + mz * Math.cos(p.miraV)); c.fov = fovFoto(); primera = true;
    } else {
      const det = vertical ? 19 : 15; camPos.set(p.x - fx * det, 6.2, p.z - fz * det);
      if (primera || c.position.distanceTo(camPos) > 60) c.position.copy(camPos); else c.position.lerp(camPos, Math.min(1, dt * 6));
      primera = false; camVer.set(p.x + fx * 22, 9.5, p.z + fz * 22); c.fov = vertical ? 78 : 62;
    }
    if (sacude) { c.position.x += (Math.random() - .5) * sacude; c.position.y += (Math.random() - .5) * sacude; }
    c.lookAt(camVer); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }

  // ---------- Foto ----------
  const v3 = new T3.Vector3();
  function enCuadro(x, y, z, margen) {
    v3.set(x, y, z).applyMatrix4(Mundo.camara.matrixWorldInverse); if (v3.z > -1) return false;
    v3.applyMatrix4(Mundo.camara.projectionMatrix);
    const c = $("vista"), k = Math.min(c.width / 16, c.height / 9), mx = k * 16 / c.width, my = k * 9 / c.height; // el recorte 16:9
    return Math.abs(v3.x) < mx * (margen || .96) && Math.abs(v3.y) < my * (margen || .96);
  }
  function evaluar() {
    const p = partida, partes = []; let rayoFoto = null, s = 0;
    const suma = (v, t) => { s += v; partes.push(t); };
    const ventana = lleva("reflex") ? 1.1 : .55;
    for (const b of Mundo.rayosVivos) {
      if (b.t > ventana || !(enCuadro(b.x, b.alto * .5, b.z) || enCuadro(b.x, b.alto * .15, b.z))) continue;
      if (!rayoFoto || b.d < rayoFoto.d) rayoFoto = b;
    }
    if (rayoFoto) {
      suma(24, "un rayo");
      if (enCuadro(rayoFoto.x, 2, rayoFoto.z) && enCuadro(rayoFoto.x, rayoFoto.alto * .9, rayoFoto.z)) suma(8, "el rayo entero");
      if (rayoFoto.d < 2200) suma(6, "bien cerca");
    }
    const em = p.embudo; if (em && em.k > .55 && Math.hypot(em.x - p.x, em.z - p.z) < 3500 && enCuadro(em.x, tor.base * .35, em.z)) suma(30, "¡un embudo!");
    const celda = p.lista.find(c => c.d < 3200 && (enCuadro(c.muro.x, tor.base * 1.2, c.muro.z) || enCuadro(c.x, tor.base * 2.5, c.z)));
    if (celda) {
      suma(Math.round(6 + 6 * celda.fuerza), "la nube de tormenta");
      if (enCuadro(celda.muro.x, tor.base, celda.muro.z) && celda.d > 500 && celda.d < 2000) suma(5, "la base de la nube bien encuadrada");
    }
    if (s && p.dentro) suma(10, "desde adentro de la tormenta");
    const alt = Math.asin(Tormentas.sol(exp.inicio + p.min * 60, zona.lat, zona.lon).y) * 180 / Math.PI;
    if (s && alt > -5 && alt < 9) suma(6, "luz de atardecer");
    if (s && p.lluvia > .6) { s *= .8; partes.push("la lluvia tapa un poco"); }
    return { puntos: Math.min(A.puntos.foto, Math.round(s) || 3), partes: partes.length ? partes : ["un paisaje sin tormenta"], rayo: rayoFoto, completa: s };
  }
  function sacarFoto() {
    const p = partida; if (!p || !p.camara) return;
    if (p.fotos.length >= A.fotosMaximas) return decir("No te queda lugar en la tarjeta de memoria.", 4);
    const r = evaluar(), c = Mundo.foto(r.rayo), x = c.getContext("2d");
    x.fillStyle = "#0009"; x.fillRect(0, 676, 1280, 44); x.fillStyle = "#fff"; x.font = "22px sans-serif"; x.textBaseline = "middle";
    x.fillText("Cazatormentas · " + zona.nombre + " · " + fecha(exp) + " " + reloj(exp, p.min), 18, 699);
    const url = c.toDataURL("image/jpeg", .9); p.fotos.push({ url, puntos: r.puntos, partes: r.partes, dentro: p.dentro });
    Sonido.clic(); $("ultima").src = url; $("ultima").hidden = false;
    $("destello").animate && $("destello").animate([{ opacity: .85 }, { opacity: 0 }], 260);
    decir("Foto " + p.fotos.length + ": " + r.puntos + " de " + A.puntos.foto + ". Se ve " + r.partes.join(", ") + ".", 6);
  }

  // ---------- El paso del tiempo ----------
  function paso(dt) {
    const p = partida; p.t += dt;
    if (p.rapido && (p.cerca < 450 || p.dentro)) { p.rapido = false; $("bEsperar").setAttribute("aria-pressed", false); decir("La tormenta está cerca: el tiempo vuelve a la velocidad normal.", 5); }
    const rapido = p.rapido ? A.velocidadEspera : 1, antes = p.min;
    p.min = Math.min(p.fin, p.min + dt * A.velocidadTiempo / 60 * rapido);
    const camino = manejar(dt, 1);
    const L = p.lista = tor.vivas(p.min, p.x, p.z), c = L[0];
    p.cerca = c ? Math.hypot(c.nucleo.x - p.x, c.nucleo.z - p.z) : 1e9;
    p.lluvia = tor.lluvia(L, p.x, p.z);
    p.dentro = !!c && L.some(q => q.fuerza > .5 && Math.hypot(q.nucleo.x - p.x, q.nucleo.z - p.z) < q.radio * .55);
    p.granizo = L.reduce((m, q) => Math.max(m, q.fuerza > .72 ? limitar(1 - Math.hypot(q.muro.x * .4 + q.nucleo.x * .6 - p.x, q.muro.z * .4 + q.nucleo.z * .6 - p.z) / (q.radio * .45), 0, 1) * (q.fuerza - .7) / .3 : 0), 0);
    p.sombra = L.reduce((m, q) => Math.max(m, q.fuerza * limitar((q.radio * 3 - q.d) / (q.radio * 2), 0, 1)), 0);
    p.verde = L.reduce((m, q) => Math.max(m, limitar((q.fuerza - .6) / .3, 0, 1) * limitar((q.radio * 2 - q.d) / q.radio, 0, 1)), 0);
    if (p.dentro) { p.inmerso += dt; avisar("dentro", "¡Estás adentro de la tormenta! Sacá la cámara.", 6); if (lleva("estacion")) p.muestras += dt; }
    else if (p.cerca < 900) avisar("cerca", "Ya casi: la lluvia más fuerte está adelante de la nube, del lado hacia donde avanza.", 7);

    // Embudo: solo en tormentas fuertes y con mucho giro
    if (!p.embudo && A.embudos && !p.rapido) { const q = L.find(q => q.giro > .4 && q.fuerza > .72 && q.d < 2600); if (q && Math.random() < dt * .03 * q.giro) { p.embudo = { id: q.id, k: 0, edad: 0, dura: 30 + Math.random() * 30 }; decir("¡Se está formando un embudo! Buscalo debajo de la parte de atrás de la nube.", 7); } }
    if (p.embudo) {
      const em = p.embudo, q = L.find(q => q.id === em.id); em.edad += dt * rapido; em.k = limitar(Math.min(em.edad / 8, (em.dura - em.edad) / 6), 0, 1);
      if (!q || em.edad > em.dura) p.embudo = null;
      else { em.x = q.muro.x + Math.sin(em.edad * .13) * 60; em.z = q.muro.z + Math.cos(em.edad * .11) * 60; }
    }
    // Daño
    const d0 = p.danio; let sacude = p.granizo * .25 + (p.v > 5 && !camino.asfalto ? (camino.tierra ? .05 : .2) * Math.min(1, p.v / 30) : 0);
    p.danio += p.granizo * dt * .045 * A.danioGranizo * (1 - tipoAuto.blindaje) * (lleva("reja") ? .45 : 1);
    if (p.embudo && p.embudo.x != null && p.embudo.k > .5) {
      const d = Math.hypot(p.embudo.x - p.x, p.embudo.z - p.z);
      if (d < 260) sacude += (1 - d / 260) * 1.6;
      if (d < 90) { p.danio += dt * .28 * A.danioTornado * (1 - tipoAuto.blindaje * .85); avisar("tornado", "¡El tornado está encima! Alejate.", 4); }
    }
    if (p.granizo > .15) avisar("granizo", "¡Granizo! Cada piedra suma daño.", 5);
    if (d0 < .5 && p.danio >= .5) decir("El vehículo está bastante golpeado. Salí del granizo si querés volver con él.", 6);

    // Rayos
    for (const r of tor.rayosEntre(antes, p.min, L)) {
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      p.marcas = (p.marcas || []).filter(m => p.min - m.min < 6); if (p.marcas.length < 250) p.marcas.push({ x: r.x, z: r.z, min: p.min });
      if (d > 4500 || p.t - p.ultimoRayo < .25 + Math.random() * .5) continue;
      p.ultimoRayo = p.t; const tierra = Math.random() < .5;
      const b = Mundo.rayo(r.x, r.z, tor.base, tierra); Sonido.trueno(d / KM);
      if (b && p.camara && lleva("disparador") && p.t - (p.autoFoto || -9) > 2.5 && (enCuadro(b.x, b.alto * .5, b.z, .85))) p.disparar = p.t + .08;
      if (b && d < 260) decir("¡Cayó muy cerca! Adentro del vehículo estás protegido por la chapa.", 4);
    }
    // Globo sonda
    if (p.globo) { p.globo.y += dt * 16; p.globo.x += tor.dir.x * dt * p.globo.y * .03; p.globo.z += tor.dir.z * dt * p.globo.y * .03; if (p.globo.y > 900) p.globo = null; }

    Mundo.actualizar({
      t: p.t, sol: Tormentas.sol(exp.inicio + p.min * 60, zona.lat, zona.lon), base: tor.base, techo: tor.techo, dir: tor.dir, lista: L, sombra: p.sombra, lluvia: p.lluvia, granizo: p.granizo, verde: p.verde, salto: p.salto,
      viento: limitar(1 - p.cerca / 2500, .1, 1), embudo: p.embudo && p.embudo.x != null ? p.embudo : null, globo: p.globo,
      auto: { x: p.x, y: sacude > .3 ? Math.random() * sacude * .2 : 0, z: p.z, giro: p.giro, vel: p.v, volante: p.volante, rolido: p.volante * Math.min(1, p.v / 30) * -.035 }
    }, dt);
    p.salto = false;
    moverCamara(dt, sacude * .5);
    Sonido.actualizar(Math.min(1, Math.abs(p.v) / 40), p.lluvia, limitar(1 - p.cerca / 1800, .08, 1) * (p.embudo ? 1.4 : .8), true);

    if (p.t > p.hasta && p.mensaje) { p.mensaje = ""; $("mensaje").textContent = ""; }
    if (!L.length && p.min > p.t0 + 30 && p.t > p.hasta) avisar("nada", tor.recorridos.length ? "Por acá no hay tormentas ahora. Podés esperar (⏩) o buscar en el mapa." : "El pronóstico prometía algo, pero hoy no se formó ninguna tormenta. Así es la caza.", 8);
    if (p.danio >= 1) return terminar("El vehículo no da más");
    if (p.min >= p.fin) return terminar("Se terminó la jornada");
  }

  // ---------- Pantalla de manejo ----------
  let ultimoHud = 0;
  function hud() {
    const p = partida, c = p.lista[0];
    $("reloj").textContent = reloj(exp, p.min) + " h · " + zona.nombre;
    let t = Math.round(Math.abs(p.v) * 36 / A.velocidadTiempo) + " km/h · Fotos " + p.fotos.length + "/" + A.fotosMaximas;
    if (c) t += "\nTormenta a " + n(p.cerca / KM, 1) + " km al " + rumbo(c.nucleo.x - p.x, c.nucleo.z - p.z);
    if (lleva("estacion")) t += "\n" + n(tor.dato("temperature_2m", p.min) - p.sombra * 4 - p.lluvia * 5) + " °C · rocío " + n(tor.dato("dew_point_2m", p.min)) + " °C · viento " + n(tor.dato("wind_speed_10m", p.min) + p.sombra * 25 + p.granizo * 40) + " km/h";
    $("estado").textContent = t; $("danio").firstElementChild.style.width = Math.min(100, p.danio * 100) + "%";
    mapa();
  }
  const ALCANCE = 3000; // unidades desde el centro del minimapa hasta el borde (30 km)
  function mapa() {
    const p = partida, c = $("mini"), x = c.getContext("2d"), W = c.width, k = W / 2 / ALCANCE, X = wx => W / 2 + (wx - p.x) * k, Y = wz => W / 2 + (wz - p.z) * k;
    x.fillStyle = "#22334a"; x.fillRect(0, 0, W, W);
    x.strokeStyle = "#ffffff1c"; x.lineWidth = 1; x.beginPath();
    for (let v = Math.ceil((p.x - ALCANCE) / 800) * 800; v < p.x + ALCANCE; v += 800) { x.moveTo(X(v), 0); x.lineTo(X(v), W); }
    for (let v = Math.ceil((p.z - ALCANCE) / 800) * 800; v < p.z + ALCANCE; v += 800) { x.moveTo(0, Y(v)); x.lineTo(W, Y(v)); }
    x.stroke();
    if (lleva("radar")) for (const q of p.lista) {
      const px = X(q.nucleo.x), py = Y(q.nucleo.z), r = q.radio * k * 1.15;
      const g = x.createRadialGradient(px, py, 0, px, py, r); const f = q.fuerza;
      g.addColorStop(0, f > .72 ? "#e0338fee" : f > .55 ? "#e4572eee" : "#f5c542dd"); g.addColorStop(.4, f > .55 ? "#f5c542cc" : "#59b86acc"); g.addColorStop(.75, "#3fae7a99"); g.addColorStop(1, "#3fae7a00");
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      const v = Math.hypot(q.vx, q.vz); if (v > 2) { const ux = q.vx / v, uz = q.vz / v; x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.moveTo(px, py); x.lineTo(px + ux * 34, py + uz * 34); x.lineTo(px + ux * 24 - uz * 7, py + uz * 24 + ux * 7); x.moveTo(px + ux * 34, py + uz * 34); x.lineTo(px + ux * 24 + uz * 7, py + uz * 24 - ux * 7); x.stroke(); }
      if (p.embudo && p.embudo.id === q.id) { x.font = "26px sans-serif"; x.fillStyle = "#fff"; x.fillText("🌪", X(q.muro.x) - 13, Y(q.muro.z) + 9); }
    }
    if (lleva("rayos")) for (const m of p.marcas || []) { x.globalAlpha = 1 - (p.min - m.min) / 6; x.fillStyle = "#ffe14d"; x.fillRect(X(m.x) - 2.5, Y(m.z) - 2.5, 5, 5); }
    x.globalAlpha = 1; x.font = "600 19px sans-serif"; x.textAlign = "center";
    // Pueblos conocidos y, en el borde, las tormentas que quedan fuera del mapa
    for (const g of pueblosMapa) if (Math.abs(g.x - p.x) < ALCANCE && Math.abs(g.z - p.z) < ALCANCE) { x.fillStyle = "#fff"; x.beginPath(); x.arc(X(g.x), Y(g.z), 4, 0, 7); x.fill(); x.fillStyle = "#ffffffbb"; x.fillText(g.nombre, X(g.x), Y(g.z) + 22); }
    if (lleva("radar") || lleva("rayos")) for (const q of p.lista) {
      const dx = q.x - p.x, dz = q.z - p.z, m = Math.max(Math.abs(dx), Math.abs(dz)); if (m < ALCANCE) continue;
      const f = (ALCANCE - 260) / m; x.fillStyle = "#ffc83d"; x.fillText("⛈ " + Math.round(Math.hypot(dx, dz) / KM) + " km", limitar(W / 2 + dx * f * k, 44, W - 44), limitar(W / 2 + dz * f * k, 22, W - 8));
    }
    if (p.destino) { x.strokeStyle = "#ffc83d"; x.lineWidth = 3; x.setLineDash([8, 6]); x.beginPath(); x.moveTo(W / 2, W / 2); for (const q of p.ruta) x.lineTo(X(q.x), Y(q.z)); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(X(p.destino.x), Y(p.destino.z), 8, 0, 7); x.stroke(); }
    const dir = p.camara ? p.mira : p.giro;
    x.save(); x.translate(W / 2, W / 2); x.rotate(-dir); x.fillStyle = "#ffc83d"; x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.fill();
    if (p.camara) { x.fillStyle = "#ffffff26"; const a = fovFoto() * Mundo.camara.aspect / 2 * Math.PI / 180; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 90, -Math.PI / 2 - a, -Math.PI / 2 + a); x.fill(); }
    x.restore();
    x.fillStyle = "#fff"; x.fillText("N", W / 2, 22);
    $("pieRadar").textContent = "60 km de lado. Tocá para ir solo." + (lleva("radar") ? " La flecha marca hacia dónde avanza cada tormenta." : lleva("rayos") ? " Los puntos amarillos son rayos." : " Sin radar ni detector: guiate mirando el cielo.");
  }
  let pueblosMapa = [];

  // ---------- Final ----------
  function terminar(motivo) {
    const p = partida; if (!p) return;
    Sonido.actualizar(0, 0, 0, false);
    const mejor = p.fotos.reduce((m, f) => !m || f.puntos > m.puntos ? f : m, null), P = A.puntos;
    const entro = p.inmerso >= 3 ? P.entrar : p.inmerso > 0 || p.avisos.cerca ? Math.round(P.entrar * .4) : 0;
    const ciencia = Math.min(P.ciencia, (lleva("estacion") && p.muestras > 3 ? 6 : p.avisos.cerca && lleva("estacion") ? 3 : 0) + p.globoPuntos);
    const vehiculo = p.avisos.cerca || p.inmerso ? Math.round(P.vehiculo * (1 - Math.min(1, p.danio))) : 0;
    const filas = [
      ["La foto", mejor ? mejor.puntos : 0, P.foto, mejor ? "La mejor muestra " + mejor.partes.join(", ") + "." : "No sacaste ninguna foto."],
      ["Entrar en la tormenta", entro, P.entrar, entro === P.entrar ? "Estuviste adentro." : entro ? "Te acercaste, pero no llegaste al corazón." : "No llegaste a la tormenta."],
      ["Ciencia", ciencia, P.ciencia, lleva("estacion") || lleva("globo") ? "Datos de la estación y del globo." : "Sin estación ni globo no hay mediciones."],
      ["Cuidar el vehículo", vehiculo, P.vehiculo, vehiculo || p.danio ? "Daño: " + Math.round(Math.min(1, p.danio) * 100) + " %." : "Solo cuenta si llegaste cerca de la tormenta."]
    ];
    const total = filas.reduce((s, f) => s + f[1], 0);
    $("finTitulo").textContent = motivo;
    $("finPuntos").textContent = total + " de 100 · " + (total >= 80 ? "¡Cazador de tormentas!" : total >= 55 ? "Muy buena cacería." : total >= 30 ? "Vas aprendiendo." : "La tormenta se te escapó.");
    $("desglose").replaceChildren(...filas.map(([nombre, v, max, texto]) => { const li = crear("li"), d = crear("div"); d.append(crear("strong", nombre), crear("small", texto)); li.append(d, crear("strong", v + " / " + max)); return li; }));
    $("fotos").replaceChildren(...(p.fotos.length ? [...p.fotos].sort((a, b) => b.puntos - a.puntos).map((f, i) => {
      const g = crear("figure"), im = crear("img"), c = crear("figcaption", f.puntos + " puntos · "), a = crear("a", "Guardar");
      im.src = f.url; im.alt = "Foto con " + f.partes.join(", "); a.href = f.url; a.download = "cazatormentas-" + (i + 1) + ".jpg"; c.append(a); g.append(im, c); return g;
    }) : [crear("p", "Ninguna todavía.", "nota")]));
    verdad(p);
    if (exp.id !== "hoy") guardar("record-" + exp.id, Math.max(total, leer("record-" + exp.id) || 0));
    partida = null; camaraFoto(false); ir("fin"); $("fin").scrollTop = 0;
  }
  function verdad() {
    const d = $("verdad");
    if (exp.id === "hoy") return d.replaceChildren(crear("p", "Las tormentas de esta partida las inventó el juego con el pronóstico. Mañana podés compararlo con lo que pase de verdad, en el mapa del clima.", "nota"));
    // Rayos vistos por el satélite a menos de 55 km de cada zona
    const filas = exp.zonas.map((z, i) => {
      const q = Tormentas.crear(exp, z); let c = 0; for (const [, x, zz] of q.rayos) if (Math.hypot(x, zz) < 55 * KM) c++;
      return { i, z, c: Math.round(c / exp.parteRayos / 10) * 10, p: puntajeZona(z) };
    }).sort((a, b) => b.c - a.c);
    const t = crear("table"), cab = crear("tr"); cab.append(crear("th", "Zona"), crear("th", "Puntaje previsto"), crear("th", "Rayos que cayeron (unos)")); t.append(cab);
    for (const f of filas) { const tr = crear("tr"); if (f.i === iz) tr.className = "tuya"; tr.append(crear("td", f.z.nombre + (f.i === iz ? " (tu elección)" : "")), crear("td", n(f.p, 1)), crear("td", n(f.c))); t.append(tr); }
    d.replaceChildren(t, crear("p", "En " + exp.horas + " horas, el sensor de rayos del satélite " + exp.satelite + " vio " + n(exp.rayosVistos) + " rayos en toda la región. El pronóstico era del modelo GFS, hecho horas antes. Dónde caen los rayos y cómo se mueven las tormentas es lo que pasó de verdad; la forma de las nubes, la lluvia, el granizo y los embudos los imagina el juego.", "nota"));
  }

  // ---------- Controles ----------
  const CODIGOS = { ArrowUp: "adelante", KeyW: "adelante", ArrowDown: "atras", KeyS: "atras", ArrowLeft: "izq", KeyA: "izq", ArrowRight: "der", KeyD: "der" };
  function controles() {
    addEventListener("keydown", e => {
      if (pantallaActual !== "jugar") return;
      const t = CODIGOS[e.code];
      if (t) { e.preventDefault(); teclas[t] = true; return; }
      if (e.repeat) return;
      if (e.code === "Space") { e.preventDefault(); partida.camara ? sacarFoto() : camaraFoto(true); }
      else if (e.code === "KeyC") camaraFoto(!partida.camara);
      else if (e.code === "KeyT") esperar();
      else if (e.code === "KeyG" && lleva("globo")) globo();
      else if (e.code === "Escape") camaraFoto(false);
    });
    addEventListener("keyup", e => { const t = CODIGOS[e.code]; if (t) teclas[t] = false; });
    addEventListener("blur", () => { for (const k in teclas) delete teclas[k]; });
    for (const b of document.querySelectorAll("[data-tecla]")) {
      const k = b.dataset.tecla;
      b.addEventListener("pointerdown", e => { e.preventDefault(); b.setPointerCapture(e.pointerId); teclas[k] = true; });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => teclas[k] = false);
    }
    // Arrastrar para mirar (en modo cámara)
    const v = $("vista"); let ant = null;
    v.addEventListener("pointerdown", e => { ant = [e.clientX, e.clientY]; v.setPointerCapture(e.pointerId); });
    v.addEventListener("pointermove", e => {
      if (!ant || !partida || !partida.camara) return;
      const k = fovFoto() * Math.PI / 180 / v.clientHeight;
      partida.mira += (e.clientX - ant[0]) * k; partida.miraV = limitar(partida.miraV + (e.clientY - ant[1]) * k, -.2, 1.1); ant = [e.clientX, e.clientY];
    });
    for (const ev of ["pointerup", "pointercancel"]) v.addEventListener(ev, () => ant = null);
    v.addEventListener("wheel", e => { if (partida && partida.camara) $("zoom").value = +$("zoom").value - Math.sign(e.deltaY) * 8; }, { passive: true });
    $("mini").addEventListener("click", e => {
      const p = partida; if (!p) return; const r = e.target.getBoundingClientRect();
      camaraFoto(false); irA(p.x + ((e.clientX - r.left) / r.width - .5) * 2 * ALCANCE, p.z + ((e.clientY - r.top) / r.height - .5) * 2 * ALCANCE);
    });
    $("bCamara").onclick = e => { e.currentTarget.blur(); camaraFoto(!partida.camara); };
    $("bFoto").onclick = e => { e.currentTarget.blur(); sacarFoto(); };
    $("bEsperar").onclick = e => { e.currentTarget.blur(); esperar(); };
    $("bGlobo").onclick = e => { e.currentTarget.blur(); globo(); };
    let callado = false; $("bSonido").onclick = e => { callado = !callado; Sonido.silenciar(callado); e.currentTarget.textContent = callado ? "🔇" : "🔊"; e.currentTarget.blur(); };
    $("bFin").onclick = () => terminar("Terminaste la cacería");
  }
  function esperar() { const p = partida; p.rapido = !p.rapido; $("bEsperar").setAttribute("aria-pressed", p.rapido); }
  function globo() {
    const p = partida; if (p.globoUsado) return;
    const c = p.lista.find(q => q.d < 1500 + q.radio);
    if (!c) return decir("Guardá el globo: soltalo a menos de 15 km de una tormenta.", 5);
    p.globoUsado = true; p.globoPuntos = Math.round(9 * limitar(c.fuerza * 1.3, .5, 1)); p.globo = { x: p.x, y: 4, z: p.z }; $("bGlobo").disabled = true;
    decir("Globo en el aire: está midiendo temperatura y viento en la tormenta.", 6);
  }

  // ---------- Bucle ----------
  let antes = 0;
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    const dt = Math.min(.05, (ahora - antes) / 1000 || .016), real = (ahora - antes) / 1000; antes = ahora;
    if (!partida || document.hidden) return;
    paso(dt); if (!partida) return;
    Mundo.dibujar(partida.camara); Mundo.adaptar(real);
    if (partida.disparar && partida.t >= partida.disparar) { partida.disparar = 0; partida.autoFoto = partida.t; sacarFoto(); }
    if (ahora - ultimoHud > 120) { ultimoHud = ahora; pueblosMapa = exp.zonas.map(z => ({ ...tor.aXZ(z.lat, z.lon), nombre: z.nombre })); hud(); }
  }

  function arrancar() {
    $("listaCiudades").replaceChildren(...[...GEO.ciudades].sort((a, b) => b[5] - a[5]).slice(0, 1500).map(c => { const o = crear("option"); o.value = nombreCiudad(c); return o; }));
    $("formHoy").onsubmit = async e => {
      e.preventDefault(); const a = $("avisoHoy"); a.textContent = "Buscando el pronóstico…";
      try { const x = await hoy($("ciudadHoy").value); a.textContent = ""; abrirPlan(x); } catch (er) { a.textContent = er.message; }
    };
    $("capasPlan").replaceChildren(...CAPAS_PLAN.map(([id, nombre]) => { const b = crear("button", nombre); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", id === capaPlan); b.onclick = () => { capaPlan = id; for (const q of $("capasPlan").children) q.setAttribute("aria-checked", q === b); dibujarPlan(); }; return b; }));
    $("cursorPlan").oninput = dibujarPlan;
    $("mapaPlan").onclick = e => {
      const c = e.target, r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * c.width, y = (e.clientY - r.top) / r.height * c.height, P = proyeccion(c);
      const d = exp.zonas.map(z => { const [px, py] = P(z.lat, z.lon); return Math.hypot(px - x, py - y); }), i = d.indexOf(Math.min(...d)); if (d[i] < 60) elegirZona(i);
    };
    $("irGaraje").onclick = garaje; $("salir").onclick = salir; $("otra").onclick = menu;
    for (const b of document.querySelectorAll("[data-ir]")) b.onclick = () => b.dataset.ir === "menu" ? menu() : (ir("plan"), dibujarPlan());
    addEventListener("resize", () => { if (listo3D) Mundo.medir(); });
    controles(); menu(); requestAnimationFrame(cuadro);
  }
  arrancar();
  return { get partida() { return partida; }, get tormentas() { return tor; }, sacarFoto, camaraFoto, irA, terminar, paso };
})();
