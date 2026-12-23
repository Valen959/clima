// ============================================================
//  EL DRON: despega del vehículo, vuela más rápido y saca fotos.
//  Mientras lo manejás, el vehículo sigue solo hacia la tormenta.
//  Medidas del mundo: 100 unidades = 1 km.
// ============================================================
window.Dron = (function () {
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // Sale justo arriba del vehículo, mirando hacia donde quieras
  const despegar = (x, z, giro) => ({ x, y: 18, z, giro, v: 40, mira: 0, miraV: .1, golpes: 0 });

  // Un instante de vuelo. Las teclas son las mismas que para manejar, más subir y bajar.
  function volar(d, teclas, dt, viento) {
    const A = AJUSTES.dron;
    const gas = (teclas.adelante ? 1 : 0) - (teclas.atras ? 1 : 0), dob = (teclas.der ? 1 : 0) - (teclas.izq ? 1 : 0), alt = (teclas.subir ? 1 : 0) - (teclas.bajar ? 1 : 0);
    const meta = gas > 0 ? A.velocidad : gas < 0 ? -A.velocidad * .3 : 0;
    d.v += limitar(meta - d.v, -dt * 130, dt * 100);
    d.giro -= dob * dt * 1.8;
    d.y = limitar(d.y + alt * dt * 22, 8, 70);
    d.x -= Math.sin(d.giro) * d.v * dt; d.z -= Math.cos(d.giro) * d.v * dt;
    // El viento de la tormenta lo sacude
    d.x += (Math.random() - .5) * viento * dt * 60; d.z += (Math.random() - .5) * viento * dt * 60;
  }

  return { despegar, volar };
})();
