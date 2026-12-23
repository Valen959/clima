// ============================================================
//  APLICACIÓN: une el mapa, los datos y los controles.
// ============================================================
(function () {
  const $ = id => document.getElementById(id);
  const crear = (tipo, texto, clase) => {
    const e = document.createElement(tipo);
    if (texto != null) e.textContent = texto;
    if (clase) e.className = clase;
    return e;
  };
  const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } };
  const grabar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // ---------- Lo que la página recuerda mientras está abierta ----------
  let capa = CAPAS[CONFIG.capaInicial] ? CONFIG.capaInicial : "temperatura";
  const elegida = () => capa;
  let ciudad = null;        // { nombre, detalle, lat, lon }
  let datosCiudad = null;   // pronóstico del lugar elegido
  let zona = null;          // { puntos, xs, ys, datos, oeste, este, norte, sur }
  let horas = [];           // horas del pronóstico, en segundos
  let paso = 0;             // hora elegida en la barra de tiempo
  let reloj = null;         // animación
  let pedido = 0;           // para ignorar respuestas viejas

  $("titulo").textContent = document.title = CONFIG.titulo;

  $("subtitulo").textContent = CONFIG.subtitulo || "";

  // ---------- Mapa base ----------
  const mapa = L.map("mapa", { minZoom: 3, maxZoom: 9, zoomControl: false, attributionControl: false,
    maxBounds: [[-80, -540], [84, 540]], worldCopyJump: true }).setView([-15, -40], 3);
  L.control.zoom({ position: "topleft", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);
  [["tierra", 210], ["colores", 300], ["bordes", 350], ["lineas", 420], ["rotulos", 450]].forEach(([n, z]) => {
    mapa.createPane(n).style.zIndex = z;
    mapa.getPane(n).style.pointerEvents = "none";
  });
  const lienzo = p => L.canvas({ pane: p, padding: 0.3 });
  const lzTierra = lienzo("tierra"), lzBordes = lienzo("bordes"), lzLineas = lienzo("lineas");
  const estilo = (r, p, o) => Object.assign({ renderer: r, pane: p, interactive: false }, o);
  L.polygon(GEO.tierra, estilo(lzTierra, "tierra", { stroke: false, fillColor: "#f5f3ec", fillOpacity: 1 })).addTo(mapa);
  L.polygon(GEO.lagos, estilo(lzTierra, "tierra", { stroke: false, fillColor: "#cfdde8", fillOpacity: 1 })).addTo(mapa);
  L.polygon(GEO.tierra, estilo(lzBordes, "bordes", { fill: false, color: "#3d4c60", weight: 1 })).addTo(mapa);
  L.polyline(GEO.paises, estilo(lzBordes, "bordes", { color: "#3d4c60", weight: 1.3 })).addTo(mapa);
  const provincias = L.polyline(GEO.provincias, estilo(lzBordes, "bordes", { color: "#3d4c60", weight: 0.6, opacity: 0.6 }));

  // Nombres de ciudades: solo los más importantes que entran sin pisarse
  const rotulos = L.layerGroup().addTo(mapa);
  function ponerRotulos() {
    mapa.getZoom() >= 5 ? provincias.addTo(mapa) : provincias.remove();
    rotulos.clearLayers();
    const b = mapa.getBounds(), ocupados = [];
    const agregar = (nombre, lat, lon) => {
      const p = mapa.latLngToContainerPoint([lat, lon]);
      const c = [p.x - 6, p.y - 10, p.x + 14 + nombre.length * 7, p.y + 10];
      if (ocupados.some(o => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1])) return;
      ocupados.push(c);
      const html = crear("span"); if (ciudad && nombre === ciudad.nombre) html.style.paddingLeft = "12px"; else html.append(crear("i"));
      html.append(nombre);
      L.marker([lat, lon], { pane: "rotulos", interactive: false, keyboard: false,
        icon: L.divIcon({ className: "rotulo", html, iconSize: null, iconAnchor: [3, 9] }) }).addTo(rotulos);
    };
    if (ciudad) agregar(ciudad.nombre, ciudad.lat, ciudad.lon);
    for (const c of GEO.ciudades) {
      if (ocupados.length >= 28) break;
      if (b.contains([c[3], c[4]])) agregar(c[0], c[3], c[4]);
    }
  }

  // ---------- Colores ----------
  const numero = hex => [1, 3, 5, 7].map(i => i < hex.length ? parseInt(hex.substr(i, 2), 16) : 255);
  const escalas = {};
  for (const k in CONFIG.colores) escalas[k] = CONFIG.colores[k].map(([v, c]) => [v, numero(c)]);
  function color(k, v) {
    const e = escalas[k];
    if (v <= e[0][0]) return e[0][1];
    for (let i = 1; i < e.length; i++) if (v <= e[i][0]) {
      const t = (v - e[i - 1][0]) / (e[i][0] - e[i - 1][0]), a = e[i - 1][1], b = e[i][1];
      return a.map((x, j) => x + (b[j] - x) * t);
    }
    return e[e.length - 1][1];
  }

  // ---------- Pintar el mapa ----------
  // La grilla tiene pocos puntos; los píxeles del medio se calculan con una
  // curva suave (Catmull-Rom) que pasa por los valores vecinos.
  const curva = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const mercator = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const inversa = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
  const NX = Math.max(3, CONFIG.columnas), NY = Math.max(3, CONFIG.filas);

  function valoresGrilla(k) {
    const c = CAPAS[k];
    return zona.datos.map(d => {
      const i = Math.round((horas[paso] - d.hourly.time[0]) / 3600);
      const v = i < 0 ? null : c.valor(d.hourly, i);
      return v == null ? NaN : v;
    });
  }
  function campo(k, ancho, alto) {
    const v = valoresGrilla(k), c = CAPAS[k], r = new Float32Array(ancho * alto);
    const en = (x, y) => v[Math.min(NY - 1, Math.max(0, y)) * NX + Math.min(NX - 1, Math.max(0, x))];
    for (let j = 0; j < alto; j++) {
      const fy = j / (alto - 1) * (NY - 1), y = Math.min(NY - 2, Math.floor(fy)), ty = fy - y;
      const filas = [];
      for (let x = -1; x <= NX; x++) filas.push(curva(en(x, y - 1), en(x, y), en(x, y + 1), en(x, y + 2), ty));
      for (let i = 0; i < ancho; i++) {
        const fx = i / (ancho - 1) * (NX - 1), x = Math.min(NX - 2, Math.floor(fx));
        let z = curva(filas[x], filas[x + 1], filas[x + 2], filas[x + 3], fx - x);
        if (c.minimo != null) z = Math.max(c.minimo, z);
        if (c.maximo != null) z = Math.min(c.maximo, z);
        r[j * ancho + i] = z;
      }
    }
    return r;
  }

  const tela = document.createElement("canvas"); tela.width = 240; tela.height = 180;
  const pincel = tela.getContext("2d");
  const imagen = L.imageOverlay("data:,", [[0, 0], [1, 1]], { pane: "colores", opacity: CONFIG.opacidad, interactive: false });
  const isobaras = L.layerGroup().addTo(mapa), flechas = L.layerGroup().addTo(mapa);

  // ---------- Promedio histórico de rayos ----------
  // El archivo pesa 1,6 MB, así que se baja recién cuando alguien elige esa capa.
  let historia = null, mes = new Date().getMonth();
  function traerHistoria() {
    if (traerHistoria.promesa) return traerHistoria.promesa;
    return traerHistoria.promesa = new Promise((bien, mal) => {
      const s = crear("script"); s.src = "datos/rayos.js";
      s.onerror = mal;
      s.onload = () => {
        const im = new Image();
        im.onerror = mal;
        im.onload = () => {
          const c = crear("canvas"); c.width = im.width; c.height = im.height;
          const g = c.getContext("2d"); g.drawImage(im, 0, 0);
          const p = g.getImageData(0, 0, c.width, c.height).data;
          historia = new Float32Array(p.length / 4);
          for (let i = 0; i < historia.length; i++) historia[i] = 0.1 * (Math.pow(10, p[i * 4] / 60) - 1);
          bien();
        };
        im.src = window.RAYOS_MES;
      };
      document.head.append(s);
    }).catch(() => { traerHistoria.promesa = null; aviso("No se pudieron traer los datos históricos de rayos.", 5000); });
  }
  // Rayos por mes cada 100 km² en un punto, mezclando las cuatro celdas vecinas
  function rayosDelMes(m, lat, lon) {
    const x = (((lon + 180) % 360 + 360) % 360) * 2 - 0.5, y = Math.max(0, Math.min(358.99, (90 - lat) * 2 - 0.5));
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
    const v = (i, j) => historia[(m * 360 + j) * 720 + (i + 720) % 720];
    return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
  }
  function campoHistorico(ancho, alto) {
    const r = new Float32Array(ancho * alto), y0 = mercator(zona.norte), y1 = mercator(zona.sur);
    for (let j = 0; j < alto; j++) {
      const lat = inversa(y0 + (y1 - y0) * (j + 0.5) / alto);
      for (let i = 0; i < ancho; i++) r[j * ancho + i] = rayosDelMes(mes, lat, zona.oeste + (zona.este - zona.oeste) * (i + 0.5) / ancho);
    }
    return r;
  }

  // ---------- En vivo ----------
  let vivo = null, cuadro = 0, relojVivo = null, turnoVivo = 0;
  function detenerVivo() { clearInterval(relojVivo); relojVivo = null; $("animarVivo").textContent = "▶"; }
  function sacarVivo() {
    turnoVivo++; detenerVivo();
    if (vivo) vivo.capas.concat(vivo.sinRadar || []).forEach(c => c.remove());
    vivo = null;
  }
  const horaCorta = t => fecha(t, { hour: "2-digit", minute: "2-digit" });
  function verCuadro(n) {
    cuadro = n; $("cursorVivo").value = n;
    vivo.capas.forEach((c, i) => c.setOpacity(i === n ? 0.8 : 0));
    const min = Math.max(0, Math.round((Date.now() / 1000 - vivo.horas[n]) / 60));
    $("horaVivo").textContent = "Radar de las " + horaCorta(vivo.horas[n]) + ", hace " + min + " minutos";
  }
  async function ponerVivo() {
    sacarVivo();
    const turno = turnoVivo, k = capa;
    $("animarVivo").hidden = $("cursorVivo").hidden = k !== "radar";
    if (k === "satelite") {
      const s = Vivo.satelite(mapa.getCenter().lng), c = s.crear().addTo(mapa);
      vivo = { capas: [c], fuente: s.fuente };
      $("fuente").replaceChildren("Fuente: ", enlaceFuente(s.fuente), ".");
      $("horaVivo").textContent = "Última imagen disponible. Suele tener entre 15 y 40 minutos.";
      return;
    }
    $("horaVivo").textContent = "Trayendo el radar…";
    try {
      const r = await Vivo.radar();
      if (turno !== turnoVivo) return;
      vivo = r;
      vivo.sinRadar.addTo(mapa);
      vivo.capas[vivo.capas.length - 1].addTo(mapa); // las demás se bajan solo si hacen falta
      $("cursorVivo").max = vivo.capas.length - 1;
      verCuadro(vivo.capas.length - 1);
    } catch (e) { if (turno === turnoVivo) $("horaVivo").textContent = "No se pudo traer el radar. Probá en un minuto."; }
  }
  const todosLosCuadros = () => vivo.capas.forEach(c => { if (!mapa.hasLayer(c)) c.addTo(mapa); });
  $("cursorVivo").oninput = e => { if (!vivo) return; detenerVivo(); todosLosCuadros(); verCuadro(+e.target.value); };
  $("animarVivo").onclick = () => {
    if (relojVivo) return detenerVivo();
    if (!vivo) return;
    todosLosCuadros(); $("animarVivo").textContent = "❚❚";
    relojVivo = setInterval(() => verCuadro((cuadro + 1) % vivo.capas.length), 700);
  };
  // Mientras se mira una capa en vivo, se renueva cada 10 minutos
  setInterval(() => { if (CAPAS[capa].vivo && !relojVivo && !document.hidden) ponerVivo(); }, 600000);

  function pintar() {
    if (CAPAS[capa].vivo) { imagen.remove(); pintado = null; mostrarValor(); if (zona) { pintarIsobaras(); pintarFlechas(); } return; }
    if (!zona) return;
    if (CAPAS[capa].historica && !historia) { imagen.remove(); pintado = null; mostrarValor(); return; }
    const z = CAPAS[capa].historica ? campoHistorico(tela.width, tela.height) : campo(capa, tela.width, tela.height), img = pincel.createImageData(tela.width, tela.height);
    for (let i = 0; i < z.length; i++) {
      if (isNaN(z[i])) continue; // sin datos: transparente
      const c = color(capa, z[i]);
      for (let j = 0; j < 4; j++) img.data[i * 4 + j] = c[j];
    }
    pincel.putImageData(img, 0, 0);
    pintado = z;
    mostrarValor();
    imagen.setUrl(tela.toDataURL()).setBounds([[zona.sur, zona.oeste], [zona.norte, zona.este]]).addTo(mapa);
    pintarIsobaras();
    pintarFlechas();
  }

  // ---------- Valor junto al cursor ----------
  // Usa los mismos números con los que se pintó el mapa. Entre los puntos de la
  // grilla el valor es una mezcla de los vecinos: es aproximado.
  let pintado = null, puntero = null; // puntero: último lugar del cursor
  function mostrarValor() {
    const g = $("valorCursor");
    g.hidden = true;
    if (!puntero || !pintado || !zona) return;
    const { lat, lng } = puntero.latlng, A = tela.width, B = tela.height;
    const y0 = mercator(zona.norte), y1 = mercator(zona.sur);
    const x = Math.round((lng - zona.oeste) / (zona.este - zona.oeste) * (A - 1));
    const y = Math.round((mercator(lat) - y0) / (y1 - y0) * (B - 1));
    if (!(x >= 0 && x < A && y >= 0 && y < B)) return; // fuera de la zona cargada
    const v = pintado[y * A + x], c = CAPAS[capa];
    if (isNaN(v)) return;
    let texto = formato(capa, v) + " " + c.unidad;
    if (c.unidad[0] === "/") texto = c.nivel(v) + " (" + Math.round(v) + c.unidad + ")";
    else if (c.nivel) texto = c.nivel(v) + ": " + texto;
    if (capa === "viento") {
      // La dirección no se puede promediar como un número: se toma la del punto más cercano
      const k = Math.round(y / (B - 1) * (NY - 1)) * NX + Math.round(x / (A - 1) * (NX - 1)), h = zona.datos[k].hourly;
      const d = h.wind_direction_10m[Math.round((horas[paso] - h.time[0]) / 3600)];
      if (d != null) texto += " del " + rumbo(d);
    }
    g.replaceChildren(crear("strong", texto), crear("small", c.nombre));
    g.hidden = false;
    // Si no entra a la derecha o abajo del cursor, se pasa al otro lado
    const p = puntero.containerPoint, t = mapa.getSize();
    g.style.left = (p.x + 18 + g.offsetWidth > t.x ? p.x - 14 - g.offsetWidth : p.x + 18) + "px";
    g.style.top = (p.y + 18 + g.offsetHeight > t.y ? p.y - 12 - g.offsetHeight : p.y + 18) + "px";
  }
  mapa.on("mousemove", e => { puntero = e; mostrarValor(); });
  mapa.on("mouseout movestart", () => { puntero = null; mostrarValor(); });

  // Isobaras: líneas que unen puntos de igual presión, cada 4 hPa
  function pintarIsobaras() {
    isobaras.clearLayers();
    if (!$("verIsobaras").checked) return;
    const A = 72, B = 54, p = campo("presion", A, B);
    const y0 = mercator(zona.norte), y1 = mercator(zona.sur);
    const lugar = (x, y) => [inversa(y0 + (y1 - y0) * y / (B - 1)), zona.oeste + (zona.este - zona.oeste) * x / (A - 1)];
    const validos = Array.from(p).filter(v => !isNaN(v));
    if (!validos.length) return;
    const desde = Math.ceil(Math.min(...validos) / 4) * 4, hasta = Math.max(...validos), carteles = [];
    for (let n = desde; n <= hasta; n += 4) {
      const tramos = [];
      for (let y = 0; y < B - 1; y++) for (let x = 0; x < A - 1; x++) {
        // En cada cuadradito vemos por qué lados cruza la línea
        const e = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], cortes = [];
        for (let k = 0; k < 4; k++) {
          const a = e[k], b = e[(k + 1) % 4], va = p[a[1] * A + a[0]], vb = p[b[1] * A + b[0]];
          if ((va < n) !== (vb < n)) { const t = (n - va) / (vb - va); cortes.push(lugar(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
        }
        for (let k = 0; k + 1 < cortes.length; k += 2) tramos.push([cortes[k], cortes[k + 1]]);
      }
      if (!tramos.length) continue;
      L.polyline(tramos, estilo(lzLineas, "lineas", { color: "#33264a", weight: n % 20 === 0 ? 2 : 1.1, opacity: 0.85 })).addTo(isobaras);
      const vista = mapa.getBounds().pad(-0.12);
      const libre = tramos.map(t => t[0]).filter(t => vista.contains(t)).find(t => {
        const q = mapa.latLngToContainerPoint(t);
        return !carteles.some(o => Math.abs(o.x - q.x) < 50 && Math.abs(o.y - q.y) < 24);
      });
      if (libre) {
        carteles.push(mapa.latLngToContainerPoint(libre));
        L.marker(libre, { pane: "rotulos", interactive: false, keyboard: false, icon: L.divIcon({ className: "isobara", html: String(n), iconSize: [30, 14] }) }).addTo(isobaras);
      }
    }
  }

  function pintarFlechas() {
    flechas.clearLayers();
    if (!$("verFlechas").checked) return;
    zona.puntos.forEach((p, k) => {
      const h = zona.datos[k].hourly, i = Math.round((horas[paso] - h.time[0]) / 3600);
      const v = h.wind_speed_10m[i], d = h.wind_direction_10m[i];
      if (v == null || d == null) return;
      const largo = Math.min(34, 12 + v * 0.45), m = 20;
      // La dirección dice de dónde viene; la flecha apunta hacia dónde va (+180°)
      L.marker([p.lat, p.lon], { pane: "lineas", interactive: false, keyboard: false, icon: L.divIcon({ className: "flecha", iconSize: [40, 40],
        html: `<svg width="40" height="40"><g transform="rotate(${d + 180} 20 20)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path id="f" d="M20 ${m + largo / 2}V${m - largo / 2}m-5 6l5-6 5 6" stroke="#fff" stroke-width="4.5"/><path d="M20 ${m + largo / 2}V${m - largo / 2}m-5 6l5-6 5 6" stroke="#16243a" stroke-width="1.8"/></g></svg>`.replace(' id="f"', "") }) }).addTo(flechas);
    });
  }

  // ---------- Pedir datos ----------
  function aviso(texto, dura) {
    $("aviso").hidden = !texto; $("aviso").textContent = texto || "";
    clearTimeout(aviso.t);
    if (dura) aviso.t = setTimeout(() => aviso(""), dura);
  }

  async function cargar() {
    const turno = ++pedido;
    detener();
    $("recargar").hidden = true;
    aviso("Trayendo el pronóstico…");
    const b = mapa.getBounds().pad(0.15);
    const norte = Math.min(84, b.getNorth()), sur = Math.max(-84, b.getSouth()), oeste = b.getWest(), este = b.getEast();
    const y0 = mercator(norte), y1 = mercator(sur), puntos = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++)
      puntos.push({ lat: inversa(y0 + (y1 - y0) * j / (NY - 1)), lon: oeste + (este - oeste) * i / (NX - 1) });
    try {
      const [datos, deCiudad] = await Promise.all([Clima.grilla(puntos), ciudad ? Clima.lugar(ciudad.lat, ciudad.lon) : null]);
      if (turno !== pedido) return; // ya se pidió otra cosa
      const anterior = horas[paso];
      zona = { puntos, datos, norte, sur, oeste, este };
      datosCiudad = deCiudad;
      if (vivo && vivo.horas) verCuadro(cuadro); // la hora del radar pasa a la hora local de la ciudad nueva
      const ahora = Math.floor(Date.now() / 3600000) * 3600;
      horas = datos[0].hourly.time.filter(t => t >= ahora);
      if (!horas.length) horas = datos[0].hourly.time;
      // Mantiene la hora que se estaba mirando al cambiar de lugar
      paso = Math.max(0, horas.indexOf(anterior));
      $("cursor").max = horas.length - 1;
      armarDias(); armarSemana(); actualizar();
      aviso("");
      if (ciudad) { buscarOportunidades(turno); mostrarAlertas(turno); }
    } catch (e) {
      if (turno !== pedido) return;
      aviso(e.message);
      $("recargar").hidden = false;
    }
    mostrarConsumo();
  }
  function mostrarConsumo() {
    $("consumo").textContent = "Consultas usadas hoy desde este navegador: unas " + Clima.usadas().toLocaleString("es") + " de 10.000.";
  }

  // ---------- Fechas en la hora del lugar elegido ----------
  const huso = () => (datosCiudad && datosCiudad.timezone) || undefined;
  const fecha = (t, o) => new Date(t * 1000).toLocaleString("es", Object.assign({ timeZone: huso() }, o));
  const claveDia = t => fecha(t, { year: "numeric", month: "2-digit", day: "2-digit" });
  const nombreDia = t => fecha(t, { weekday: "short", day: "numeric" }).replace(",", "").replace(/^./, c => c.toUpperCase());
  const formato = (k, v) => v == null || isNaN(v) ? "–" : v.toLocaleString("es", { maximumFractionDigits: CAPAS[k].decimales, minimumFractionDigits: CAPAS[k].decimales });
  const rumbo = d => ["norte", "noreste", "este", "sudeste", "sur", "sudoeste", "oeste", "noroeste"][Math.round(d / 45) % 8];

  function armarDias() {
    $("dias").replaceChildren();
    const cortes = horas.map((t, i) => i).filter(i => i === 0 || claveDia(horas[i]) !== claveDia(horas[i - 1]));
    cortes.forEach((i, n) => {
      const s = crear("span", n === 0 ? "Hoy" : nombreDia(horas[i]));
      const fin = cortes[n + 1] || horas.length - 1;
      s.style.left = 100 * i / (horas.length - 1) + "%";
      s.style.width = 100 * (fin - i) / (horas.length - 1) + "%";
      $("dias").append(s);
    });
  }

  // ---------- Panel de la ciudad ----------
  function indiceCiudad() { return Math.round((horas[paso] - datosCiudad.hourly.time[0]) / 3600); }

  function mostrarCiudad() {
    const hay = !!(ciudad && datosCiudad && horas.length);
    $("ciudad").hidden = !hay; $("bienvenida").hidden = hay;
    if (!hay) return;
    $("nombreCiudad").textContent = ciudad.nombre;
    $("detalleCiudad").textContent = ciudad.detalle || "";
    $("guardar").textContent = esFavorita(ciudad) ? "Guardada ✓" : "Guardar";
    const h = datosCiudad.hourly, i = indiceCiudad(), lista = [];
    for (const k in CAPAS) {
      if (CAPAS[k].grupo !== "El tiempo") continue;
      const v = CAPAS[k].valor(h, i);
      let extra = " " + CAPAS[k].unidad;
      if (k === "viento" && h.wind_direction_10m[i] != null) extra += " del " + rumbo(h.wind_direction_10m[i]);
      lista.push([CAPAS[k].nombre, formato(k, v), extra]);
    }
    $("valores").replaceChildren(...lista.map(([n, v, u]) => {
      const d = crear("div"), dd = crear("dd", v); dd.append(crear("small", u));
      d.append(crear("dt", n), dd); return d;
    }));
    mostrarCaza(h, i);
    dibujarGrafico();
  }

  // ---------- Tarjeta de caza ----------
  // Agrupa por día las horas que todavía no pasaron
  function diasDe(h) {
    const dias = new Map();
    h.time.forEach((t, i) => {
      if (t < horas[0] || t > horas[horas.length - 1]) return;
      const k = claveDia(t); if (!dias.has(k)) dias.set(k, []); dias.get(k).push(i);
    });
    return dias;
  }
  const soloHora = t => fecha(t, { hour: "2-digit", minute: "2-digit" });
  const sobre10 = v => Math.round(v) + "/10";

  function mostrarCaza(h, i) {
    const hoy = claveDia(horas[0]), actual = claveDia(horas[paso]);
    let delDia = null;
    $("diasCaza").replaceChildren(...[...diasDe(h)].map(([k, ii]) => {
      const m = Caza.mejor(h, ii), b = crear("button");
      if (k === actual) delDia = m;
      b.type = "button"; b.setAttribute("aria-pressed", k === actual);
      const n = crear("strong", String(Math.round(Math.max(0, m.v))));
      n.style.borderBottomColor = "rgb(" + color("caza", Math.max(1.5, m.v)).slice(0, 3).map(Math.round) + ")";
      b.append(crear("span", k === hoy ? "Hoy" : fecha(h.time[ii[0]], { weekday: "short" })), n, crear("small", m.v < 1.5 ? "–" : soloHora(h.time[m.i])));
      b.title = Caza.nivel(m.v) + ", mejor hora " + soloHora(h.time[m.i]);
      b.onclick = () => { detener(); irA(Math.max(0, horas.indexOf(h.time[m.i]))); };
      return b;
    }));
    const v = Caza.puntaje(h, i);
    window.LUGAR_ACTUAL = { dia: fecha(horas[paso], { day: "numeric", month: "long", year: "numeric" }), lugar: ciudad.nombre, puntaje: delDia ? sobre10(Math.max(0, delDia.v)) : "–" };
    $("resumenCaza").textContent = v == null ? "Sin datos para esta hora." :
      nombreDia(horas[paso]) + ", " + soloHora(horas[paso]) + ": " + Caza.nivel(v).toLowerCase() + " (" + sobre10(v) + ")." +
      (delDia && delDia.v >= 1.5 && delDia.i !== i ? " La mejor hora del día es a las " + soloHora(h.time[delDia.i]) + ", con " + sobre10(delDia.v) + "." : "");
    $("porque").replaceChildren(...Caza.porque(h, i).map(([n, val, estado, texto]) => {
      const li = crear("li"); li.dataset.estado = estado;
      li.append(crear("b", { "A favor": "✓", "A medias": "~", "En contra": "✗" }[estado]), crear("strong", n), " " + val + ". " + texto);
      li.firstChild.title = estado; li.firstChild.setAttribute("aria-label", estado);
      return li;
    }));
    const m = Caza.movimiento(h, i), de = (n, f) => h[n] && h[n][i] != null ? f(h[n][i]) : "–";
    const sol = datosCiudad.daily && datosCiudad.daily.sunset.find(t => claveDia(t) === actual), r = CAPAS.rayos.valor(h, i);
    const datos = [
      ["Las tormentas irían", m ? "hacia el " + rumbo(m.hacia) + ", a " + Math.round(m.kmh) + " km/h" : "–"],
      ["Rayos previstos", r == null ? "–" : nivelRayos(r)],
      ["Base de las nubes de tormenta", de("convective_cloud_base", x => x > 0 ? "a unos " + x.toLocaleString("es", { maximumFractionDigits: 0 }) + " m" : "no se prevén")],
      ["Nubes bajas que tapan la vista", de("cloud_cover_low", x => Math.round(x) + " %")],
      ["Visibilidad", de("visibility", x => Math.round(x / 1000) + " km")],
      ["Puesta del sol", sol ? soloHora(sol) : "–"]
    ];
    $("datosCaza").replaceChildren(...datos.map(([n, x]) => { const d = crear("div"); d.append(crear("dt", n), crear("dd", x)); return d; }));
  }

  // ---------- Oportunidades alrededor ----------
  // 1. Mira 24 puntos a unos 80 km entre sí, alrededor del lugar elegido.
  // 2. Si no hay nada cerca, usa los puntos que ya se bajaron para pintar el mapa.
  // 3. Si tampoco hay, busca en tres anillos más lejanos. Solo en ese caso gasta más.
  const marcaZona = L.circleMarker([0, 0], { radius: 13, color: "#16243a", weight: 3, fill: false, interactive: false });
  const CERCA = CONFIG.distanciaCerca, LEJOS = [1500, 2200, 3000];

  function puntosCerca(c) {
    const p = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i || j) {
      const lat = Math.max(-84, Math.min(84, c.lat + j * 80 / 111));
      p.push({ lat, lon: c.lon + i * 80 / (111 * Math.max(0.1, Math.cos(lat * Math.PI / 180))) });
    }
    return p;
  }
  // Las mejores horas de cada día en cada punto, si llegan al puntaje mínimo
  function oportunidades(c, datos, minimo) {
    const lista = [];
    for (const d of datos) {
      if (d.elevation === 0) continue; // casi siempre es mar
      const lugar = { lat: d.hourly.lat, lon: d.hourly.lon }, a = Caza.distancia(c, lugar);
      for (const [dia, ii] of diasDe(d.hourly)) {
        const m = Caza.mejor(d.hourly, ii);
        if (m.v >= minimo) lista.push({ v: m.v, t: d.hourly.time[m.i], dia, km: a.km, grados: a.grados, ...lugar });
      }
    }
    return lista;
  }
  // Elige sin repetir: ni el mismo día en puntos vecinos, ni más de dos por día
  function elegir(lista, cuantas, separacion) {
    const r = [];
    for (const z of lista) if (r.length < cuantas && r.filter(e => e.dia === z.dia).length < 2 && r.every(e => e.dia !== z.dia || Caza.distancia(e, z).km > separacion)) r.push(z);
    return r;
  }
  function filaZona(z) {
    const li = crear("li"), b = crear("button", null, "enlace");
    let cerca = null, dist = 80; // la ciudad conocida más cercana, para ubicarse
    for (const g of GEO.ciudades) {
      if (Math.abs(g[3] - z.lat) > 0.75) continue;
      const x = Caza.distancia(z, { lat: g[3], lon: g[4] }).km;
      if (x < dist) { dist = x; cerca = g[0]; }
    }
    b.type = "button";
    b.append(crear("strong", sobre10(z.v)), " " + nombreDia(z.t) + " a las " + soloHora(z.t) + ", " +
      (z.km < 25 ? "acá mismo" : "a " + (Math.round(z.km / 10) * 10).toLocaleString("es") + " km al " + rumbo(z.grados) + (cerca ? ", por la zona de " + cerca : "")));
    if (z.v >= 7.5) b.append(crear("small", "Peligrosa: mirarla solo desde un lugar cerrado."));
    b.onclick = () => {
      detener();
      marcaZona.setLatLng([z.lat, z.lon]).addTo(mapa);
      irA(Math.max(0, horas.indexOf(z.t)));
      if (!mapa.getBounds().pad(-0.15).contains([z.lat, z.lon])) mapa.panTo([z.lat, z.lon]);
    };
    li.append(b); return li;
  }
  async function mostrarAlertas(turno) {
    const c = ciudad, mundo = enlaceFuente({ texto: "lista mundial de la OMM", enlace: "https://severeweather.wmo.int/list.html" });
    $("alertas").replaceChildren("Alertas oficiales: miralas en la ", mundo, " o en el servicio meteorológico de tu país.");
    const a = await Vivo.alertas(c.lat, c.lon);
    if (turno !== pedido || !a) return;
    const nws = enlaceFuente({ texto: "National Weather Service", enlace: "https://www.weather.gov/" });
    $("alertas").replaceChildren(crear("strong", a.length ? "Alertas oficiales ahora: " + [...new Set(a)].join(", ") + ". " : "Sin alertas oficiales ahora. "), "Fuente: ", nws, ".");
  }

  async function buscarOportunidades(turno) {
    const c = ciudad;
    const escribir = (texto, zonas) => { $("textoZonas").textContent = texto; $("zonas").replaceChildren(...zonas.map(filaZona)); };
    marcaZona.remove();
    escribir("Buscando alrededor…", []);
    try {
      const vecinos = await Clima.grilla(puntosCerca(c));
      if (turno !== pedido) return;
      let datos = [datosCiudad].concat(vecinos, zona.datos);
      const todas = oportunidades(c, datos, CONFIG.puntajeMinimo);
      const cerca = elegir(todas.filter(z => z.km <= CERCA).sort((a, b) => b.v - a.v), 5, 120);
      const aviso = " Las horas son las de " + (c.nombre === "Punto elegido" ? "ese punto" : c.nombre) + ".";
      if (cerca.length) return escribir("Las mejores a menos de " + CERCA + " km, en los próximos " + CONFIG.dias + " días." + aviso, cerca);
      let lejos = todas.filter(z => z.km > CERCA && z.km <= LEJOS[2]);
      if (!lejos.length) {
        escribir("Nada cerca. Buscando más lejos…", []);
        const anillos = [];
        for (const km of LEJOS) for (let k = 0; k < 16; k++) {
          const p = Caza.destino(c, km, k * 22.5);
          if (Math.abs(p.lat) < 80) anillos.push(p);
        }
        const d = await Clima.grilla(anillos);
        if (turno !== pedido) return;
        datos = datos.concat(d);
        lejos = oportunidades(c, d, CONFIG.puntajeMinimo);
      }
      const n = elegir(lejos.sort((a, b) => a.km - b.km || b.v - a.v), 3, 300);
      if (!n.length) {
        // Ni lejos hay algo bueno: por lo menos muestra lo mejor que se vio
        const flojas = elegir(oportunidades(c, datos, 1).sort((a, b) => b.v - a.v), 3, 300);
        if (flojas.length) return escribir("Está todo tranquilo: no encontré oportunidades a menos de " + LEJOS[2].toLocaleString("es") + " km. Esto es lo mejor que vi, con puntaje bajo." + aviso, flojas);
      }
      escribir(n.length ? "No hay oportunidades a menos de " + CERCA + " km en los próximos " + CONFIG.dias + " días. Estas son las más cercanas que encontré." + aviso
        : "No encontré oportunidades a menos de " + LEJOS[2].toLocaleString("es") + " km en los próximos " + CONFIG.dias + " días.", n);
    } catch (e) { if (turno === pedido) escribir("No se pudo buscar alrededor. " + e.message, []); }
    finally { mostrarConsumo(); }
  }

  // Doce barras: cuántos rayos caen en la ciudad en cada mes del año
  function dibujarMeses() {
    const W = 310, abajo = 98, v = MESES.map((n, m) => rayosDelMes(m, ciudad.lat, ciudad.lon)), max = Math.max(...v, 0.1);
    $("tituloGrafico").textContent = "Rayos por mes en " + ciudad.nombre + " (cada 100 km²)";
    const s = v.map((z, m) => {
      const x = 4 + m * 25.5, alto = z / max * 78;
      return `<g><title>${MESES[m]}: ${formato("rayosMes", z)}</title><rect x="${x}" y="4" width="25" height="110" fill="transparent"/><rect x="${x + 2}" y="${abajo - alto}" width="20" height="${alto}" rx="2" fill="${m === mes ? "#16243a" : "#1f5fae"}" opacity="${m === mes ? 1 : 0.55}"/>` +
        (m === mes || z === max ? `<text x="${x + 12}" y="${abajo - alto - 4}" text-anchor="middle">${formato("rayosMes", z)}</text>` : "") +
        `<text x="${x + 12}" y="112" text-anchor="middle">${MESES[m][0].toUpperCase()}</text></g>`;
    }).join("");
    $("grafico").innerHTML = `<svg viewBox="0 0 ${W} 118" role="img" aria-label="Rayos promedio de cada mes">${s}<line x1="0" x2="${W}" y1="${abajo}" y2="${abajo}" stroke="#9aa7b5"/></svg>`;
    [...$("grafico").querySelectorAll("g")].forEach((g, m) => { g.onclick = () => elegirMes(m); });
  }

  function dibujarGrafico() {
    const capa = CAPAS[elegida()].vivo ? "caza" : elegida(); // lo que está en vivo no tiene pronóstico
    if (CAPAS[capa].historica) {
      if (historia) dibujarMeses(); else { $("tituloGrafico").textContent = CAPAS[capa].nombre; $("grafico").textContent = "Trayendo los datos…"; }
      return;
    }
    const c = CAPAS[capa], h = datosCiudad.hourly, W = 310, H = 118, arriba = 10, abajo = 98, izq = 30;
    $("tituloGrafico").textContent = c.nombre + " en " + ciudad.nombre + " (" + (c.rotulo || c.unidad) + ")";
    const d0 = Math.round((horas[0] - h.time[0]) / 3600);
    const v = horas.map((t, i) => c.valor(h, d0 + i)), buenos = v.filter(x => x != null);
    if (!buenos.length) { $("grafico").textContent = "Sin datos para este lugar."; return; }
    const salto = capa === "lluvia" ? 2 : capa === "cape" ? 500 : 5; // de a cuánto crece la escala
    const min = c.minimo != null ? c.minimo : Math.floor(Math.min(...buenos) / salto) * salto;
    const max = c.maximo != null ? c.maximo : Math.max(min + salto, Math.ceil(Math.max(...buenos) / salto) * salto);
    const X = i => izq + i * (W - izq - 4) / (v.length - 1), Y = z => abajo - (z - min) / (max - min) * (abajo - arriba);
    let s = "";
    [min, (min + max) / 2, max].forEach(m => { s += `<line x1="${izq}" x2="${W}" y1="${Y(m)}" y2="${Y(m)}" stroke="#e3e8ed"/><text x="${izq - 5}" y="${Y(m) + 4}" text-anchor="end">${m.toLocaleString("es")}</text>`; });
    horas.forEach((t, i) => { if (i && claveDia(t) !== claveDia(horas[i - 1])) s += `<line x1="${X(i)}" x2="${X(i)}" y1="${arriba}" y2="${abajo}" stroke="#e3e8ed"/>` + (X(i) < W - 20 ? `<text x="${X(i) + 3}" y="113">${fecha(t, { weekday: "short" })}</text>` : ""); });
    if (c.barras) v.forEach((z, i) => { if (z > 0) s += `<rect x="${X(i) - 0.7}" width="1.4" y="${Y(z)}" height="${abajo - Y(z)}" fill="#1f5fae"/>`; });
    else {
      let d = "", corte = true;
      v.forEach((z, i) => { if (z == null) { corte = true; return; } d += (corte ? "M" : "L") + X(i).toFixed(1) + " " + Y(z).toFixed(1); corte = false; });
      s += `<path d="${d}" fill="none" stroke="#1f5fae" stroke-width="2" stroke-linejoin="round"/>`;
    }
    s += `<line x1="${X(paso)}" x2="${X(paso)}" y1="${arriba - 6}" y2="${abajo}" stroke="#16243a" stroke-width="1.5"/>`;
    $("grafico").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución hora por hora">${s}</svg><div id="globo" hidden></div>`;
    const svg = $("grafico").firstChild;
    const cual = e => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(v.length - 1, Math.round(((e.clientX - r.left) / r.width * W - izq) / (W - izq - 4) * (v.length - 1)))); };
    svg.onmousemove = e => {
      const i = cual(e), g = $("globo"); g.hidden = false;
      g.textContent = fecha(horas[i], { weekday: "short", hour: "2-digit", minute: "2-digit" }) + ": " + formato(capa, v[i]) + (c.unidad[0] === "/" ? "" : " ") + c.unidad;
      g.style.left = Math.max(22, Math.min(78, X(i) / W * 100)) + "%";
    };
    svg.onmouseleave = () => { $("globo").hidden = true; };
    svg.onclick = e => { detener(); irA(cual(e)); };
  }

  function armarSemana() {
    const cuerpo = $("semana").tBodies[0]; cuerpo.replaceChildren();
    if (!datosCiudad) return;
    const h = datosCiudad.hourly, dias = new Map();
    h.time.forEach((t, i) => { const k = claveDia(t); if (!dias.has(k)) dias.set(k, []); dias.get(k).push(i); });
    const ahora = Date.now() / 1000 - 3600;
    for (const ii of dias.values()) {
      if (h.time[ii[ii.length - 1]] < ahora) continue; // día que ya pasó
      const de = n => ii.map(i => h[n][i]).filter(x => x != null);
      const T = de("temperature_2m"), P = de("precipitation"), G = de("wind_gusts_10m");
      if (!T.length) continue;
      const f = crear("tr");
      [claveDia(h.time[ii[0]]) === claveDia(Date.now() / 1000) ? "Hoy" : nombreDia(h.time[ii[0]]), Math.round(Math.min(...T)) + "°", Math.round(Math.max(...T)) + "°",
        P.reduce((a, b) => a + b, 0).toLocaleString("es", { maximumFractionDigits: 1 }) + " mm",
        G.length ? Math.round(Math.max(...G)) + " km/h" : "–"].forEach(x => f.append(crear("td", x)));
      cuerpo.append(f);
    }
  }

  // ---------- Tiempo ----------
  function irA(n) { paso = n; actualizar(); }
  function actualizar() {
    if (!horas.length) return;
    $("cursor").value = paso;
    const texto = fecha(horas[paso], { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    $("hora").textContent = texto.replace(/^./, c => c.toUpperCase()) + (huso() ? " (hora local de " + (ciudad.nombre === "Punto elegido" ? "ese punto" : ciudad.nombre) + ")" : " (tu hora)");
    $("cursor").setAttribute("aria-valuetext", texto);
    pintar(); mostrarCiudad();
  }
  function detener() { clearInterval(reloj); reloj = null; $("animar").textContent = "▶"; $("animar").setAttribute("aria-label", "Animar"); }
  $("animar").onclick = () => {
    if (reloj) return detener();
    if (!horas.length) return;
    $("animar").textContent = "❚❚"; $("animar").setAttribute("aria-label", "Pausar");
    reloj = setInterval(() => irA((paso + 1) % horas.length), CONFIG.velocidad);
  };
  $("cursor").oninput = e => { detener(); irA(+e.target.value); };

  // ---------- Fuentes ----------
  function enlaceFuente(f) {
    const a = crear("a", f.texto); a.href = f.enlace; a.target = "_blank"; a.rel = "noopener"; return a;
  }
  const otras = [
    ["Satélite: América, Pacífico y este de Asia", { texto: "NASA GIBS, con GOES (NOAA) e Himawari (JMA)", enlace: "https://www.earthdata.nasa.gov/gibs" }],
    ["Satélite: Europa, África y oeste de Asia", { texto: "EUMETSAT, satélites Meteosat", enlace: "https://view.eumetsat.int/" }],
    ["Alertas oficiales", { texto: "Organización Meteorológica Mundial y, en Estados Unidos, National Weather Service", enlace: "https://severeweather.wmo.int/" }],
    ["Buscador de ciudades", { texto: "GeoNames, a través de Open-Meteo", enlace: "https://www.geonames.org/" }],
    ["Costas, límites y nombres del mapa", { texto: "Natural Earth, de dominio público", enlace: "https://www.naturalearthdata.com/" }],
    ["Licencias", { texto: "Open-Meteo: CC BY 4.0. Rayos históricos (WGLC): CC BY-SA 4.0, en una versión reducida para este sitio", enlace: "https://creativecommons.org/licenses/" }]
  ];
  for (const [n, f] of Object.values(CAPAS).filter(c => c.fuente).map(c => [c.nombre, c.fuente]).concat(otras)) {
    const dd = crear("dd"); dd.append(enlaceFuente(f));
    $("listaFuentes").append(crear("dt", n), dd);
  }

  // ---------- Mes (para el promedio de rayos) ----------
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  MESES.forEach((n, i) => { const o = crear("option", n); o.value = i; $("mes").append(o); });
  function elegirMes(m) { mes = m; $("mes").value = m; pintar(); mostrarCiudad(); }
  $("mes").value = mes;
  $("mes").onchange = e => elegirMes(+e.target.value);

  // ---------- Capas y leyenda ----------
  const grupos = [...new Set(Object.values(CAPAS).map(c => c.grupo))];
  const orden = grupos.flatMap(g => Object.keys(CAPAS).filter(k => CAPAS[k].grupo === g));
  let grupo = "";
  for (const k of orden) {
    if (CAPAS[k].grupo !== grupo) $("listaCapas").append(crear("div", grupo = CAPAS[k].grupo, "grupo"));
    const b = crear("button", CAPAS[k].nombre); b.type = "button"; b.setAttribute("role", "radio"); b.dataset.capa = k;
    b.onclick = () => elegirCapa(k);
    $("listaCapas").append(b);
  }
  $("listaCapas").onkeydown = e => {
    const s = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!s) return;
    e.preventDefault();
    elegirCapa(orden[(orden.indexOf(capa) + s + orden.length) % orden.length]);
    document.querySelector("#listaCapas [aria-checked=true]").focus();
  };
  function elegirCapa(k) {
    capa = k;
    document.querySelectorAll("#listaCapas button").forEach(b => { const si = b.dataset.capa === k; b.setAttribute("aria-checked", si); b.tabIndex = si ? 0 : -1; });
    const c = CAPAS[k], e = CONFIG.colores[k] || [];
    $("nombreCapa").textContent = c.nombre + (c.vivo ? "" : " (" + (c.rotulo || c.unidad) + ")");
    $("barra").hidden = $("marcas").hidden = !!c.vivo;
    $("vivo").hidden = !c.vivo;
    $("leyendaVivo").hidden = !c.leyenda; $("leyendaVivo").textContent = c.leyenda || "";
    // En la leyenda los colores van separados por igual, para que se lean bien
    $("barra").style.background = "linear-gradient(90deg," + e.map((x, i) => x[1] + " " + 100 * i / (e.length - 1) + "%").join(",") + ")";
    $("marcas").replaceChildren(...e.map((x, i) => { const s = crear("span", x[0].toLocaleString("es")); s.style.left = 100 * i / (e.length - 1) + "%"; return s; }));
    $("explica").textContent = c.explica;
    if (c.fuente) $("fuente").replaceChildren("Fuente: ", enlaceFuente(c.fuente), ".");
    // El promedio del mes no cambia hora por hora: en vez de la barra de tiempo se elige el mes
    $("elegirMes").hidden = !c.historica; $("tiempo").hidden = !!(c.historica || c.vivo);
    if (c.vivo) { detener(); ponerVivo(); } else sacarVivo();
    if (c.historica) { detener(); if (!historia) traerHistoria().then(() => { pintar(); mostrarCiudad(); }); }
    pintar(); mostrarCiudad();
  }
  $("queEs").onclick = () => { const v = $("explica").hidden; $("explica").hidden = !v; $("queEs").setAttribute("aria-expanded", v); };
  $("verFlechas").onchange = $("verIsobaras").onchange = pintar;

  // ---------- Elegir ciudad ----------
  function elegirCiudad(c, acercar) {
    ciudad = c; datosCiudad = null;
    grabar("ultima", c);
    cerrarLista(); $("texto").value = "";
    if (acercar !== false) mapa.setView([c.lat, c.lon], CONFIG.zoomCiudad, { animate: false });
    marcador.setLatLng([c.lat, c.lon]).addTo(mapa);
    ponerRotulos(); mostrarFavoritas(); cargar();
  }
  const marcador = L.circleMarker([0, 0], { radius: 7, color: "#16243a", weight: 2.5, fillColor: "#ffc83d", fillOpacity: 1, interactive: false });
  mapa.on("click", e => {
    const p = e.latlng.wrap();
    elegirCiudad({ nombre: "Punto elegido", detalle: "Latitud " + p.lat.toFixed(2) + ", longitud " + p.lng.toFixed(2), lat: p.lat, lon: p.lng }, mapa.getZoom() < 5);
  });

  const favoritas = () => leer("favoritas", []);
  const misma = (a, b) => Math.abs(a.lat - b.lat) < 0.02 && Math.abs(a.lon - b.lon) < 0.02;
  const esFavorita = c => favoritas().some(f => misma(f, c));
  $("guardar").onclick = () => {
    const f = favoritas();
    if (!esFavorita(ciudad)) {
      f.push(Object.assign({}, ciudad)); grabar("favoritas", f);
    } else grabar("favoritas", f.filter(x => !misma(x, ciudad)));
    mostrarFavoritas(); mostrarCiudad();
  };
  function mostrarFavoritas() {
    $("misCiudades").replaceChildren(...favoritas().map(c => {
      const s = crear("span"), b = crear("button", c.nombre), q = crear("button", "×", "quitar");
      b.type = q.type = "button"; q.setAttribute("aria-label", "Quitar " + c.nombre);
      b.onclick = () => elegirCiudad(c);
      q.onclick = () => { grabar("favoritas", favoritas().filter(x => !misma(x, c))); mostrarFavoritas(); mostrarCiudad(); };
      s.append(b, q); return s;
    }));
  }

  // ---------- Buscador ----------
  let espera, opciones = [], marcada = -1, busqueda = 0;
  function cerrarLista() { busqueda++; clearTimeout(espera); $("resultados").hidden = true; $("texto").setAttribute("aria-expanded", "false"); opciones = []; marcada = -1; }
  function mostrarLista(lista, nota) {
    opciones = lista; marcada = lista.length ? 0 : -1;
    $("resultados").replaceChildren(...lista.map((c, i) => {
      const li = crear("li", c.nombre); li.setAttribute("role", "option"); li.append(crear("small", c.detalle));
      li.onmousedown = e => { e.preventDefault(); elegirCiudad(c); };
      return li;
    }));
    if (nota) $("resultados").append(crear("li", nota, "nota"));
    $("resultados").hidden = !lista.length && !nota;
    $("texto").setAttribute("aria-expanded", String(!$("resultados").hidden));
    marcar();
  }
  function marcar() { [...$("resultados").children].forEach((li, i) => li.setAttribute("aria-selected", i === marcada)); }
  $("texto").oninput = () => {
    clearTimeout(espera);
    const q = $("texto").value.trim(), turno = ++busqueda;
    if (q.length < 2) return cerrarLista();
    const cerca = Clima.buscarCerca(q);
    mostrarLista(cerca, "Buscando más lugares…");
    espera = setTimeout(async () => {
      let mundo = [], nota = "";
      try { mundo = await Clima.buscarMundo(q); } catch (e) { nota = "Sin conexión con el buscador: solo se ven ciudades grandes."; }
      if (turno !== busqueda) return;
      const lista = mundo.length ? mundo : cerca;
      mostrarLista(lista, nota || (lista.length ? "" : "No encontré ese lugar. Probá con otra forma de escribirlo."));
    }, 350);
  };
  $("texto").onkeydown = e => {
    if (e.key === "Escape") return cerrarLista();
    if (!opciones.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); marcada = (marcada + (e.key === "ArrowDown" ? 1 : -1) + opciones.length) % opciones.length; marcar(); }
    if (e.key === "Enter") { e.preventDefault(); elegirCiudad(opciones[marcada]); }
  };
  $("texto").onblur = () => setTimeout(cerrarLista, 150);

  // ---------- Al mover el mapa ----------
  // No se piden datos solos: así no se gasta el límite gratuito sin querer.
  $("recargar").onclick = cargar;
  mapa.on("moveend", () => {
    ponerRotulos();
    if (capa === "satelite" && vivo && Vivo.satelite(mapa.getCenter().lng).fuente.texto !== vivo.fuente.texto) ponerVivo();
    if (!zona) { $("recargar").hidden = !!ciudad; return; }
    const cubierto = L.latLngBounds([zona.sur, zona.oeste], [zona.norte, zona.este]);
    const lejos = mapa.getBounds().getEast() - mapa.getBounds().getWest() < (zona.este - zona.oeste) / 3;
    $("recargar").hidden = cubierto.contains(mapa.getBounds()) && !lejos;
  });

  // ---------- Arranque ----------
  elegirCapa(capa); mostrarFavoritas(); ponerRotulos();
  const ultima = leer("ultima", null);
  if (ultima && typeof ultima.lat === "number") elegirCiudad(ultima);
  else { $("recargar").hidden = false; $("texto").focus(); }
})();
