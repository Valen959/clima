// Sonidos hechos con ruido, sin archivos: motor, lluvia, viento y truenos.
window.Sonido = (function () {
  let ctx, salida, ruido, motor, motorG, lluviaG, vientoG, activo = true;
  function iniciar() {
    if (ctx) return ctx.resume();
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    salida = ctx.createGain(); salida.gain.value = activo ? .7 : 0; salida.connect(ctx.destination);
    ruido = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const capa = (tipo, f) => {
      const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = ruido; s.loop = true; q.type = tipo; q.frequency.value = f; g.gain.value = 0;
      s.connect(q).connect(g).connect(salida); s.start(); return g;
    };
    lluviaG = capa("highpass", 1800); vientoG = capa("lowpass", 420);
    motor = ctx.createOscillator(); motor.type = "sawtooth"; const f = ctx.createBiquadFilter(); f.frequency.value = 240;
    motorG = ctx.createGain(); motorG.gain.value = 0; motor.connect(f).connect(motorG).connect(salida); motor.start();
  }
  const ir = (p, v) => p.setTargetAtTime(v, ctx.currentTime, .15);
  function actualizar(vel, lluvia, viento, encendido) {
    if (!ctx) return;
    ir(motor.frequency, 38 + vel * 75); ir(motorG.gain, encendido ? .05 + vel * .05 : 0);
    ir(lluviaG.gain, lluvia * .28); ir(vientoG.gain, viento * .4);
  }
  // El trueno llega tarde: 3 segundos por km, acelerados igual que el resto del juego
  function trueno(km) {
    if (!ctx || km > 25) return;
    const t = ctx.currentTime + km * 3 / AJUSTES.velocidadTiempo, dura = 1.2 + km * .16, s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruido; s.loop = true; q.type = "lowpass"; q.frequency.setValueAtTime(Math.max(90, 1800 / (1 + km * .8)), t); q.frequency.exponentialRampToValueAtTime(60, t + dura);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(Math.min(1.1, 2.4 / (1 + km * .45)), t + .03 + km * .01); g.gain.exponentialRampToValueAtTime(.001, t + dura);
    s.connect(q).connect(g).connect(salida); s.start(t, Math.random() * 2); s.stop(t + dura + .1);
  }
  function clic() {
    if (!ctx) return;
    for (const dt of [0, .07]) { const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + dt; s.buffer = ruido; g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + .04); s.connect(g).connect(salida); s.start(t, Math.random()); s.stop(t + .05); }
  }
  function silenciar(v) { activo = !v; if (ctx) ir(salida.gain, activo ? .7 : 0); }
  return { iniciar, actualizar, trueno, clic, silenciar };
})();
