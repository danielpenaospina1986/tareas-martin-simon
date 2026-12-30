// Animaciones con carácter de juego. Cada una responde a algo que pasó: un toque, un crédito
// ganado o perdido, un día completo. Con "Reducir movimiento" activo no corre ninguna.
const quieto = matchMedia("(prefers-reduced-motion: reduce)");
export const animado = () => !quieto.matches && !document.hidden;
const REBOTE = "cubic-bezier(.3,1.7,.5,1)";
const CUNA = '<svg viewBox="0 0 20 20"><path d="M2 18V2A16 16 0 0 1 18 18Z"/></svg>';
const centro = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

function pieza(clase, x, y) {
  const e = document.createElement("i");
  e.className = clase; e.innerHTML = CUNA; e.style.left = x + "px"; e.style.top = y + "px"; e.setAttribute("aria-hidden", "true");
  document.body.append(e);
  return e;
}
const correr = (e, cuadros, op) => { const a = e.animate(cuadros, { fill: "both", ...op }); a.finished.then(() => e.remove(), () => e.remove()); return a; };

export const saltar = (el, escala = 1.18) => { if (el && animado()) el.animate([{ transform: "scale(1)" }, { transform: `scale(${escala})` }, { transform: "scale(1)" }], { duration: 380, easing: REBOTE }); };
export const negar = (el) => { if (el && animado()) el.animate([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380, easing: "ease-out" }); };
export const deslizar = (el, x) => { if (el && x && animado()) el.animate([{ transform: `translateX(${x}px)`, opacity: .2 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.9,.3,1)" }); };
export const mover = (el, porcentaje) => { if (el && porcentaje && animado()) el.animate([{ transform: `translateX(${porcentaje}%)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.35,.5,1)" }); };

// Los cuartos de reloj viajan de la tarea al saldo
export function volar(desde, hasta, cuantos) {
  if (!animado() || !desde || !hasta) return 0;
  const [x, y] = centro(desde), [u, v] = centro(hasta), n = Math.min(cuantos, 8), dura = 620;
  for (let i = 0; i < n; i++) {
    const dx = u - x, dy = v - y, lado = (i % 2 ? 1 : -1) * (26 + i * 7);
    correr(pieza("vuela", x, y), [
      { transform: "translate(-50%,-50%) scale(.4) rotate(0deg)", opacity: 0 },
      { transform: `translate(calc(-50% + ${lado}px),calc(-50% - 34px)) scale(1.35) rotate(${lado * 2}deg)`, opacity: 1, offset: .3, easing: "cubic-bezier(.5,0,.8,.6)" },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.8) rotate(360deg)`, opacity: 1 }
    ], { duration: dura, delay: i * 90, easing: "ease-out" });
  }
  return dura; // cuándo llega el primero
}

// Los cuartos nuevos se llenan uno por uno y el número va subiendo con ellos
export function llenar(relojes, texto, antes, ahora, escribir, espera) {
  if (!animado()) return;
  const cuartos = [...(relojes?.querySelectorAll(".si") || [])];
  cuartos.slice(Math.max(0, antes)).slice(0, 12).forEach((p, i) => p.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 320, delay: espera + i * 90, fill: "backwards", easing: REBOTE }));
  if (!texto) return;
  const pasos = Math.min(Math.abs(ahora - antes), 12), final = texto.textContent;
  texto.textContent = escribir(antes);
  for (let i = 1; i <= pasos; i++) setTimeout(() => { texto.textContent = i === pasos ? final : escribir(Math.round(antes + (ahora - antes) * i / pasos)); }, espera + i * 90);
  setTimeout(() => saltar(texto, 1.12), espera + pasos * 90);
}

export function estallar(x, y, cuantos = 10, radio = 70) {
  if (!animado()) return;
  for (let i = 0; i < cuantos; i++) {
    const a = Math.PI * 2 * i / cuantos + Math.random() * .5, r = radio * (.6 + Math.random() * .6);
    correr(pieza("chispa c" + i % 6, x, y), [
      { transform: "translate(-50%,-50%) scale(.3)", opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * r}px),calc(-50% + ${Math.sin(a) * r}px)) scale(1) rotate(${r * 3}deg)`, opacity: 1, offset: .6 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * r * 1.15}px),calc(-50% + ${Math.sin(a) * r + 34}px)) scale(.3) rotate(${r * 4}deg)`, opacity: 0 }
    ], { duration: 700, easing: "cubic-bezier(.15,.8,.4,1)" });
  }
}

// Día completo: lluvia corta sobre la zona de ese niño
export function celebrar(zona, espera = 0) {
  if (!animado() || !zona) return;
  const r = zona.getBoundingClientRect(), alto = Math.min(innerHeight, r.bottom);
  for (let i = 0; i < 34; i++) {
    const x = r.left + Math.random() * r.width, giro = (Math.random() - .5) * 900;
    correr(pieza("chispa c" + i % 6, x, -20), [
      { transform: "translate(-50%,0) rotate(0deg)", opacity: 1 },
      { transform: `translate(calc(-50% + ${(Math.random() - .5) * 120}px),${alto * (.6 + Math.random() * .4)}px) rotate(${giro}deg)`, opacity: 1, offset: .8 },
      { transform: `translate(calc(-50% + ${(Math.random() - .5) * 140}px),${alto + 30}px) rotate(${giro * 1.2}deg)`, opacity: 0 }
    ], { duration: 1500 + Math.random() * 900, delay: espera + Math.random() * 350, easing: "cubic-bezier(.3,.2,.6,1)" });
  }
}
