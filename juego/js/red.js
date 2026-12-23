// ============================================================
//  TORMENTAGRAM: una red social DE MENTIRA, solo adentro del juego.
//  Nada se sube a internet: las fotos quedan guardadas en este navegador.
//  Acá también están los objetivos y los rangos de ciencia.
// ============================================================
window.Red = (function () {
  const $ = id => document.getElementById(id);
  const crear = (tag, texto, clase) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (clase) e.className = clase; return e; };
  const n = v => v.toLocaleString("es");
  const leer = () => { try { return JSON.parse(localStorage.getItem("tormentagram")); } catch (e) { return null; } };

  // Lo que se recuerda entre una partida y otra
  const cuenta = Object.assign({ usuario: "cazador_de_tormentas", posteos: [], ciencia: 0, mediciones: 0, cumplidos: [], likesViejos: 0, seguidoresViejos: 0 }, leer());
  function guardar() {
    // Si el navegador se queda sin lugar, se borran las fotos más viejas (sus likes no se pierden)
    for (;;) {
      try { localStorage.setItem("tormentagram", JSON.stringify(cuenta)); return; }
      catch (e) { if (cuenta.posteos.length < 2) return; archivar(); }
    }
  }
  function archivar() { const p = cuenta.posteos.shift(); cuenta.likesViejos += p.likes; cuenta.seguidoresViejos += p.seguidores; }

  // Los likes van llegando de a poco, como en una red de verdad
  const avance = p => 1 - Math.exp(-(Date.now() - p.cuando) / 1000 / AJUSTES.red.segundosLikes);
  const likesDe = p => Math.round(p.likes * avance(p));
  const likes = () => cuenta.likesViejos + cuenta.posteos.reduce((s, p) => s + likesDe(p), 0);
  const seguidores = () => AJUSTES.red.seguidoresIniciales + cuenta.seguidoresViejos + cuenta.posteos.reduce((s, p) => s + Math.round(p.seguidores * avance(p)), 0);

  const GENTE = ["nube_loca", "meteo.sofi", "rayo_mcgreen", "tormentero99", "abuela_radar", "cumulo_nimbo", "lluvia.y.mate", "granizo_fan"];
  const FRASES = {
    tornado: ["¡¡UN TORNADO!! 😱", "¡Qué miedo! Cuidate mucho.", "La mejor foto del año."],
    rayo: ["¡Qué rayo! ⚡", "¿Cómo hiciste para agarrarlo justo?", "Impresionante."],
    dron: ["¡Desde el aire se ve increíble! 🚁", "Quiero ese dron."],
    nube: ["Esa nube es enorme.", "Parece un platillo volador.", "Qué linda base."],
    nada: ["Lindo campo.", "¿Y la tormenta? 😅"]
  };
  const elegir = a => a[Math.floor(Math.random() * a.length)];

  // foto: { url, puntos, marcas: { rayo, tornado, nube, dron, dentro }, lugar }
  function publicar(foto) {
    return new Promise(listo => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement("canvas"); c.width = 420; c.height = 236; c.getContext("2d").drawImage(im, 0, 0, 420, 236);
        const m = foto.marcas, A = AJUSTES.red, fans = seguidores();
        // Mejor foto = más likes. Las cosas difíciles suman más.
        const valor = foto.puntos + (m.tornado ? 40 : 0) + (m.rayo ? 10 : 0) + (m.dron ? 8 : 0) + (m.dentro ? 8 : 0);
        // Si publicás muchas parecidas seguidas, la gente se aburre
        const tipo = m.tornado ? "tornado" : m.rayo ? "rayo" : m.nube ? "nube" : "nada";
        const repetidas = cuenta.posteos.filter(p => p.tipo === tipo && Date.now() - p.cuando < 15 * 60e3).length;
        const interes = Math.pow(.75, repetidas) * (.85 + Math.random() * .3);
        const comentarios = [];
        for (const k of [tipo, m.dron ? "dron" : tipo]) { const t = elegir(FRASES[k]); if (!comentarios.some(q => q[1] === t)) comentarios.push([elegir(GENTE), t]); }
        cuenta.posteos.push({
          url: c.toDataURL("image/jpeg", .72), cuando: Date.now(), tipo, marcas: m, texto: foto.lugar, comentarios,
          likes: Math.round((valor * valor / 25 + fans * valor / 150 + 3) * interes * A.generosidad),
          seguidores: Math.round(Math.pow(valor, 1.6) / 20 * interes * A.generosidad)
        });
        while (cuenta.posteos.length > 30) archivar();
        guardar(); listo();
      };
      im.src = foto.url;
    });
  }

  // ---------- Ciencia: puntos que se juntan para siempre y rangos ----------
  const RANGOS = [[0, "Aficionado"], [50, "Observador"], [150, "Colaborador"], [350, "Investigador"], [700, "Científico de campo"]];
  const nivel = () => RANGOS.filter(r => cuenta.ciencia >= r[0]).length - 1;
  const rango = () => RANGOS[nivel()][1];
  const premio = () => nivel() * 5; // puntos extra para gastar en el garaje
  function sumarCiencia(puntos) { const antes = nivel(); cuenta.ciencia += puntos; cuenta.mediciones++; guardar(); return nivel() > antes ? rango() : ""; }

  // ---------- Objetivos ----------
  const hay = k => cuenta.posteos.some(p => p.marcas[k]) || cuenta.cumplidos.includes(k);
  const OBJETIVOS = [
    { id: "primera", nombre: "Publicá tu primera foto", meta: 1, va: () => cuenta.posteos.length },
    { id: "rayo", nombre: "Publicá una foto con un rayo", meta: 1, va: () => +hay("rayo") },
    { id: "dron", nombre: "Publicá una foto sacada con el dron", meta: 1, va: () => +hay("dron") },
    { id: "tornado", nombre: "Publicá la foto de un tornado", meta: 1, va: () => +hay("tornado") },
    { id: "likes100", nombre: "Juntá 100 likes", meta: 100, va: likes },
    { id: "likes1000", nombre: "Juntá 1.000 likes", meta: 1000, va: likes },
    { id: "seg100", nombre: "Llegá a 100 seguidores", meta: 100, va: seguidores },
    { id: "seg500", nombre: "Llegá a 500 seguidores", meta: 500, va: seguidores },
    { id: "seg2000", nombre: "Llegá a 2.000 seguidores", meta: 2000, va: seguidores },
    { id: "med1", nombre: "Hacé tu primera medición científica", meta: 1, va: () => cuenta.mediciones },
    { id: "med20", nombre: "Hacé 20 mediciones", meta: 20, va: () => cuenta.mediciones },
    { id: "inv", nombre: "Alcanzá el rango de Investigador", meta: 350, va: () => cuenta.ciencia }
  ];
  // Devuelve los objetivos que se acaban de cumplir
  function revisar() {
    const nuevos = OBJETIVOS.filter(o => !cuenta.cumplidos.includes(o.id) && o.va() >= o.meta);
    if (nuevos.length) {
      cuenta.cumplidos.push(...nuevos.map(o => o.id));
      for (const k of ["rayo", "dron", "tornado"]) if (hay(k) && !cuenta.cumplidos.includes(k)) cuenta.cumplidos.push(k);
      guardar();
    }
    return nuevos;
  }

  // ---------- La pantalla ----------
  function dibujar() {
    revisar();
    $("redResumen").textContent = n(cuenta.posteos.length) + " publicaciones · " + n(seguidores()) + " seguidores · " + n(likes()) + " likes";
    $("redCiencia").textContent = "Ciencia: " + n(cuenta.ciencia) + " puntos · Rango: " + rango() + (premio() ? " (+" + premio() + " puntos para el garaje)" : "");
    $("objetivos").replaceChildren(...OBJETIVOS.map(o => {
      const li = crear("li"), v = Math.min(o.meta, o.va()), listo = cuenta.cumplidos.includes(o.id), b = crear("progress"); b.max = o.meta; b.value = listo ? o.meta : v;
      li.className = listo ? "listo" : ""; li.append(crear("span", (listo ? "🏅 " : "○ ") + o.nombre), b, crear("small", listo ? "¡Cumplido!" : n(v) + " de " + n(o.meta)));
      return li;
    }));
    // Si no cambió la lista de fotos, solo se actualizan los números (así no parpadean)
    const muro = $("muro"), firma = cuenta.posteos.map(p => p.cuando).join();
    if (muro.dataset.firma !== firma) {
      muro.dataset.firma = firma;
      muro.replaceChildren(...(cuenta.posteos.length ? [...cuenta.posteos].reverse().map(p => {
        const a = crear("article"), im = crear("img"); im.src = p.url; im.alt = "Foto publicada en " + p.texto;
        const l = crear("strong", "", "likes"); l.dataset.cuando = p.cuando;
        a.append(crear("b", "@" + cuenta.usuario), im, l, crear("small", p.texto), ...p.comentarios.map(([q, t]) => { const c = crear("p"); c.append(crear("b", q + " "), t); return c; }));
        return a;
      }) : [crear("p", "Todavía no publicaste nada. Sacá una foto y tocá «Publicar».", "nota")]));
    }
    for (const l of muro.querySelectorAll(".likes")) { const p = cuenta.posteos.find(q => q.cuando == l.dataset.cuando); if (p) l.textContent = "❤ " + n(likesDe(p)) + " likes"; }
  }
  $("usuario").value = cuenta.usuario;
  $("usuario").onchange = e => { cuenta.usuario = e.target.value.replace(/[^a-zA-Z0-9._]/g, "").slice(0, 24) || "cazador_de_tormentas"; e.target.value = cuenta.usuario; $("muro").dataset.firma = "-"; guardar(); dibujar(); };

  return { publicar, sumarCiencia, rango, premio, revisar, dibujar, likes, seguidores, get cuenta() { return cuenta; } };
})();
