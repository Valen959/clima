// ============================================================
//  TORMENTAS: dónde está cada una en cada minuto, y cuándo caen los rayos.
//  - En las expediciones reales, salen de lo que vio un satélite.
//  - En "Hoy", el juego las inventa a partir del pronóstico.
//  Medidas del mundo: 100 unidades = 1 km. "x" crece al este y "z" al sur.
// ============================================================
window.Tormentas = (function () {
  const KM = 100, limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  function crear(expedicion, zona) {
    const cos = Math.cos(zona.lat * Math.PI / 180);
    const aXZ = (lat, lon) => ({ x: (lon - zona.lon) * 111.2 * cos * KM, z: -(lat - zona.lat) * 111.2 * KM });
    const real = !!expedicion.celdas, h = zona.h;

    // Un dato del pronóstico a cualquier minuto (mezcla las dos horas vecinas)
    function dato(nombre, min) {
      const a = h[nombre]; if (!a) return null;
      const f = limitar((expedicion.inicio + min * 60 - h.time[0]) / 3600, 0, a.length - 1.001), i = Math.floor(f);
      return a[i] == null ? a[i + 1] : a[i] + ((a[i + 1] == null ? a[i] : a[i + 1]) - a[i]) * (f - i);
    }
    function hora(min) { return limitar(Math.round((expedicion.inicio + min * 60 - h.time[0]) / 3600), 0, h.time.length - 3); }

    const i0 = hora(zona.sale + 60), g = Caza.ingredientes(h, i0) || { cape: 500, cizalla: 5, disparador: 0, energia: .3 };
    const mov = Caza.movimiento(h, i0) || { kmh: 25, hacia: 90 };
    const rumbo = mov.hacia * Math.PI / 180, dir = { x: Math.sin(rumbo), z: -Math.cos(rumbo) };
    // Base de la nube: unos 125 m por cada grado entre la temperatura y el rocío
    const base = limitar(125 * ((dato("temperature_2m", zona.sale) ?? 28) - (dato("dew_point_2m", zona.sale) ?? 18)), 700, 2300) / 1000 * KM;
    const techo = limitar(8500 + g.cape * 1.7, 8500, 15500) / 1000 * KM;

    // Cada recorrido es una lista de puntos: [minuto, x, z, rayos cada 10 minutos, radio]
    let recorridos;
    if (real) recorridos = expedicion.celdas.map(c => c.map(([m, la, lo, n, r]) => { const p = aXZ(la, lo); return [m, p.x, p.z, n, r * KM]; }));
    else {
      recorridos = [];
      const puntaje = Caza.puntaje(h, i0) || 0, hay = Math.random() < limitar(.25 + .5 * g.disparador + puntaje * .05, .1, .97);
      const n = hay ? 1 + Math.floor(Math.random() * 2 + puntaje / 2.2) : 0, paso = mov.kmh / 12 * KM; // lo que avanza en 5 minutos
      for (let k = 0; k < n; k++) {
        const a = Math.random() * 6.283, d = (k ? 25 + Math.random() * 50 : 18 + Math.random() * 14) * KM;
        const nace = zona.sale + (k ? Math.random() * 60 - 20 : -15), dura = limitar(35 + g.cizalla * 5 + Math.random() * 40, 40, 200);
        // nace corriente arriba, para que pase cerca
        const x = Math.sin(a) * d - dir.x * paso * 3, z = Math.cos(a) * d - dir.z * paso * 3;
        const fuerza = 15 + g.cape / 14 * (.5 + Math.random()), radio = (5 + g.energia * 5 + Math.random() * 3) * KM, c = [];
        for (let m = 0; m <= dura; m += 5) {
          const vida = Math.sin(Math.PI * Math.min(1, .12 + m / dura * .85));
          c.push([nace + m, x + dir.x * paso * m / 5, z + dir.z * paso * m / 5, fuerza * vida, radio * (.6 + .4 * vida)]);
        }
        recorridos.push(c);
      }
    }

    // Las tormentas vivas en un minuto, de la más cercana a la más lejana
    function vivas(min, x, z) {
      const r = [];
      recorridos.forEach((c, id) => {
        const a = c[0][0] - 6, b = c[c.length - 1][0] + 6;
        if (min < a || min > b) return;
        const f = limitar((min - c[0][0]) / 5, 0, c.length - 1.001), i = Math.floor(f), p = c[i], q = c[i + 1], k = f - i;
        const mezcla = j => p[j] + (q[j] - p[j]) * k;
        // Velocidad media en los 20 minutos vecinos
        const u = c[Math.max(0, i - 2)], v = c[Math.min(c.length - 1, i + 2)], dt = (v[0] - u[0]) || 5;
        const aparece = Math.min(1, (min - a) / 8, (b - min) / 8);
        const fuerza = limitar(.38 + .62 * Math.log(Math.max(1, mezcla(3) / 6)) / Math.log(50), .3, 1) * aparece;
        const radio = limitar(mezcla(4), 420, 1050), px = mezcla(1), pz = mezcla(2);
        r.push({ id, x: px, z: pz, fuerza, radio, vx: (v[1] - u[1]) / dt, vz: (v[2] - u[2]) / dt, // unidades por minuto
          giro: limitar((g.cizalla - 11) / 9, 0, 1) * limitar((fuerza - .6) / .25, 0, 1), d: Math.hypot(px - x, pz - z), dir,
          // dónde cae la lluvia más fuerte y dónde gira la nube
          nucleo: { x: px + dir.x * radio * .35, z: pz + dir.z * radio * .35 }, muro: { x: px - dir.x * radio * .42, z: pz - dir.z * radio * .42 } });
      });
      return r.sort((a, b) => a.d - b.d);
    }

    // Cuánto llueve en un punto (0 = nada, 1 = el corazón de una tormenta fuerte)
    function lluvia(lista, x, z) {
      let s = 0;
      for (const c of lista) { const dx = x - c.nucleo.x, dz = z - c.nucleo.z; s = Math.max(s, c.fuerza * Math.exp(-(dx * dx + dz * dz) / (c.radio * c.radio * .3))); }
      return s;
    }

    // Lista de rayos reales: [segundo, x, z]
    const rayos = []; let sig = 0;
    if (real) {
      const L = expedicion.rayos, b = expedicion.limites; let s = 0;
      for (let i = 0; i < L.length; i += 3) { s += L[i]; const p = aXZ(b[0] + L[i + 1] / 100, b[2] + L[i + 2] / 100); rayos.push([s, p.x, p.z]); }
    }
    // Los rayos que caen entre dos momentos
    function rayosEntre(m0, m1, lista) {
      const r = [], azar = n => (Math.random() - .5) * n;
      if (real) {
        if (sig && rayos[sig - 1][0] > m0 * 60) sig = 0;
        while (sig < rayos.length && rayos[sig][0] < m0 * 60) sig++;
        // El satélite ubica cada rayo con unos 8 km de error: el resto es azar
        while (sig < rayos.length && rayos[sig][0] < m1 * 60) { r.push({ x: rayos[sig][1] + azar(700), z: rayos[sig][2] + azar(700) }); sig++; }
      } else for (const c of lista) {
        const p = c.fuerza * c.fuerza * 9 * (m1 - m0);
        if (Math.random() < p) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * c.radio * .8; r.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d }); }
      }
      return r;
    }

    return { KM, aXZ, dato, hora, vivas, lluvia, rayosEntre, base, techo, dir, mov, g, real, recorridos, rayos };
  }

  // Dónde está el sol: x al este, y hacia arriba, z al sur
  function sol(segundos, lat, lon) {
    const r = Math.PI / 180, f = new Date(segundos * 1000);
    const n = (f - Date.UTC(f.getUTCFullYear(), 0, 1)) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI * (n + 11) / 365.25) * r;
    const H = ((f.getUTCHours() + f.getUTCMinutes() / 60) * 15 + lon - 180) * r;
    const y = Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(H);
    return { x: -Math.cos(dec) * Math.sin(H), y, z: -(Math.sin(dec) * Math.cos(lat * r) - Math.cos(dec) * Math.sin(lat * r) * Math.cos(H)) };
  }
  return { crear, sol, KM };
})();
