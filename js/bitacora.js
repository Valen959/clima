// ============================================================
//  SEGURIDAD Y BITÁCORA
//  La bitácora se guarda solo en este navegador: nadie más la ve.
// ============================================================
(function () {
  const $ = id => document.getElementById(id);

  // ---------- ¿A qué distancia cayó? ----------
  // La luz llega al instante; el sonido recorre 1 km cada 3 segundos, más o menos.
  let inicio = null, contador = null;
  $("trueno").onclick = () => {
    if (inicio == null) {
      inicio = performance.now();
      $("trueno").textContent = "¡Escuché el trueno!";
      contador = setInterval(() => {
        const s = (performance.now() - inicio) / 1000;
        $("distanciaRayo").textContent = Math.floor(s) + " segundos…";
        if (s > 90) terminar("Pasaron 90 segundos: el trueno no llegó hasta acá, o no se oyó. Seguí atento.");
      }, 200);
      return;
    }
    const s = (performance.now() - inicio) / 1000;
    terminar("Cayó a unos " + (s / 3).toLocaleString("es", { maximumFractionDigits: 1 }) + " km. " +
      "Si lo oíste, el próximo puede caer donde estás: entrá ya a un edificio o a un auto cerrado, y esperá 30 minutos desde el último trueno.");
  };
  function terminar(texto) {
    clearInterval(contador); inicio = null;
    $("trueno").textContent = "Vi un rayo";
    $("distanciaRayo").textContent = texto;
  }

  // ---------- Bitácora ----------
  const leer = () => { try { return JSON.parse(localStorage.getItem("bitacora")) || []; } catch (e) { return []; } };
  const grabar = l => {
    try { localStorage.setItem("bitacora", JSON.stringify(l)); return true; }
    catch (e) { $("avisoBitacora").textContent = "Este navegador no dejó guardar la anotación."; return false; }
  };
  const crear = (tipo, texto) => { const e = document.createElement(tipo); e.textContent = texto; return e; };

  function mostrar() {
    const l = leer();
    $("bajarBitacora").hidden = !l.length;
    $("anotaciones").replaceChildren(...l.map((a, i) => {
      const li = document.createElement("li"), q = crear("button", "Borrar");
      q.type = "button"; q.className = "enlace"; q.setAttribute("aria-label", "Borrar la anotación del " + a.dia);
      q.onclick = () => {
        // Pide un segundo toque, para no borrar sin querer
        if (q.dataset.seguro) { const n = leer(); n.splice(i, 1); grabar(n); mostrar(); }
        else { q.dataset.seguro = 1; q.textContent = "¿Seguro? Tocá otra vez"; }
      };
      li.append(crear("strong", a.dia + ", " + a.lugar), crear("p", "Puntaje previsto: " + a.puntaje + ". Pasó: " + a.paso + "."));
      if (a.nota) li.append(crear("p", a.nota));
      li.append(q);
      return li;
    }));
  }
  $("formBitacora").onsubmit = e => {
    e.preventDefault();
    const d = window.LUGAR_ACTUAL;
    if (!d) { $("avisoBitacora").textContent = "Primero elegí una ciudad."; return; }
    const l = leer();
    l.unshift({ dia: d.dia, lugar: d.lugar, puntaje: d.puntaje, paso: $("quePaso").value, nota: $("nota").value.trim() });
    if (!grabar(l)) return;
    $("nota").value = ""; $("avisoBitacora").textContent = "Anotado.";
    mostrar();
  };
  $("bajarBitacora").onclick = () => {
    const celda = t => '"' + String(t).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
    const filas = [["Día", "Lugar", "Puntaje previsto", "Qué pasó", "Nota"]].concat(leer().map(a => [a.dia, a.lugar, a.puntaje, a.paso, a.nota]));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + filas.map(f => f.map(celda).join(",")).join("\n")], { type: "text/csv" }));
    a.download = "bitacora-de-tormentas.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  mostrar();
})();
