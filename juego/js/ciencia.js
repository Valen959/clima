// ============================================================
//  CIENCIA: las mediciones que podés hacer y cuántos puntos valen.
//  Cada medición se puede hacer una vez por tormenta.
//  Para inventar una nueva, copiá una de la lista y cambiala.
// ============================================================
window.Ciencia = (function () {
  const n = (v, d) => v.toLocaleString("es", { maximumFractionDigits: d || 0 });
  const mezclar = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const TAMANOS = [[.25, "como una arveja (1 cm)"], [.5, "como una moneda (2,5 cm)"], [.8, "como una pelota de golf (4 cm)"], [9, "como un huevo (5 cm o más)"]];

  // s es la "situación": lo que está pasando en este momento del juego
  const MEDICIONES = [
    { id: "trueno", icono: "⚡", nombre: "Calcular la distancia de un rayo", puntos: 6,
      falta: s => !s.rayo ? "Esperá a que caiga un rayo." : "",
      // Es una pregunta: la contestás vos
      pregunta: s => {
        const seg = Math.max(3, Math.round(s.rayo.km * 3)), bien = seg / 3;
        return {
          texto: "Viste el rayo y el trueno llegó " + seg + " segundos después. El sonido tarda unos 3 segundos en recorrer 1 km. ¿A cuánto cayó?",
          opciones: mezclar([bien, bien * 3, Math.max(.3, bien / 3)]).map(v => ({ texto: n(v, 1) + " km", bien: v === bien })),
          dato: "Rayo a " + n(bien, 1) + " km (" + seg + " s entre el rayo y el trueno)"
        };
      } },
    { id: "rafaga", icono: "💨", nombre: "Medir viento y temperatura", puntos: 8,
      falta: s => !s.lleva("estacion") ? "Necesitás la estación meteorológica." : s.cerca > 1500 ? "Acercate a menos de 15 km de la tormenta." : "",
      medir: s => "Ráfaga de " + n(s.viento) + " km/h y " + n(s.temperatura) + " °C (el aire frío que baja de la tormenta)" },
    { id: "lluvia", icono: "🌧", nombre: "Medir la lluvia", puntos: 5,
      falta: s => s.lluvia < .25 ? "Tiene que estar lloviendo fuerte sobre el vehículo." : "",
      medir: s => "Lluvia de " + n(s.lluvia * 90) + " mm por hora" },
    { id: "granizo", icono: "🧊", nombre: "Medir el granizo", puntos: 10,
      falta: s => s.granizo < .1 ? "Solo cuando está granizando." : "",
      medir: s => "Granizo " + TAMANOS.find(t => s.granizo < t[0])[1] },
    { id: "tornado", icono: "🌪", nombre: "Clasificar un tornado", puntos: 15,
      falta: s => !s.tornado ? "Solo cuando hay un tornado a menos de 25 km." : "",
      pregunta: s => ({
        texto: "Mirá el tornado. La escala Fujita mejorada va de EF0 (débil, fino) a EF5. ¿Cuál parece este? Fijate el ancho.",
        opciones: [0, 1, 2, 3].map(k => ({ texto: ["EF0: muy fino", "EF1: fino", "EF2: ancho", "EF3: muy ancho"][k], bien: k === s.tornado.ef })),
        dato: "Tornado EF" + s.tornado.ef + " a " + n(s.tornado.km, 1) + " km"
      }) },
    { id: "perfil", icono: "🚁", nombre: "Perfil del aire con el dron", puntos: 12,
      falta: s => !s.dron ? "Lanzá el dron." : s.dron.y < 40 ? "Subí más el dron (tecla Q)." : s.dron.cerca > 1500 ? "Llevá el dron a menos de 15 km de la tormenta." : "",
      medir: s => "El dron midió " + n(s.temperatura - s.dron.y * .1) + " °C a " + n(s.dron.y * 10) + " m de altura" }
  ];

  // La clave evita medir dos veces lo mismo en la misma tormenta
  const clave = (m, s) => m.id + "-" + (m.id === "tornado" ? (s.tornado ? s.tornado.numero : "") : s.tormenta);

  return { MEDICIONES, clave };
})();
