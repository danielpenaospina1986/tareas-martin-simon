// Sonidos hechos en el momento, sin archivos. En iPhone respetan el modo silencio.
let ctx = null, pendiente = null;
// El navegador solo deja sonar después de un toque: cada toque lo despierta (iPhone lo duerme al salir de la app)
function despertar() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const listo = () => { if (pendiente && ctx.state === "running") { const q = pendiente; pendiente = null; q(ctx, ctx.currentTime + .02); } };
    if (ctx.state === "running") listo(); else ctx.resume().then(listo, () => {});
  } catch (e) { /* sin audio */ }
}
for (const x of ["touchend", "click"]) document.addEventListener(x, despertar, { capture: true, passive: true });

function tocar(que) {
  if (!ctx || ctx.state === "closed" || document.hidden) return;
  // Si estaba dormido, suena apenas despierte; si ya pasó un momento, mejor nada
  if (ctx.state === "running") return que(ctx, ctx.currentTime + .02);
  const pedido = Date.now();
  ctx.resume().then(() => { if (Date.now() - pedido < 600) que(ctx, ctx.currentTime + .02); }, () => {});
}

function ruido(c, t, dura, frec, q, fuerza) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dura), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = "bandpass"; f.frequency.value = frec; f.Q.value = q; g.gain.value = fuerza;
  s.connect(f).connect(g).connect(c.destination); s.start(t);
}
function campana(c, t, nota, fuerza, dura) {
  // Parciales desafinados: suena a metal y no a flauta
  for (const [m, v, k] of [[1, 1, 1], [2.76, .5, .6], [5.4, .25, .35], [8.9, .1, .2]]) {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = nota * m;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(fuerza * v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dura * k);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dura * k + .02);
  }
}
// "Cha-chín": la palanca, el cajón y la campanilla
export function cajaEn(c, t) {
  ruido(c, t, .05, 2600, 1.2, .5); ruido(c, t + .07, .07, 1500, 1, .55);
  campana(c, t + .15, 1318, .2, .5); campana(c, t + .24, 1760, .24, 1);
  for (let i = 0; i < 4; i++) ruido(c, t + .3 + i * .055, .03, 6500 + i * 500, 5, .28);
}
// "Fiu, fiu, fiu": tres silbidos que caen, cada uno más bajo
export function fiuEn(c, t) {
  [[1500, 700], [1250, 560], [1050, 330]].forEach(([de, a], i) => {
    const u = t + i * .3, dura = i === 2 ? .42 : .24, o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(de, u); o.frequency.exponentialRampToValueAtTime(a, u + dura);
    g.gain.setValueAtTime(.0001, u); g.gain.exponentialRampToValueAtTime(.26, u + .03); g.gain.setValueAtTime(.26, u + dura * .55); g.gain.exponentialRampToValueAtTime(.0001, u + dura);
    o.connect(g).connect(c.destination); o.start(u); o.stop(u + dura + .02);
  });
}
// Al abrir la app todavía no hay permiso para sonar: queda pendiente para el primer toque
export const fiuPronto = () => { pendiente = fiuEn; despertar(); };
export const caja = () => tocar(cajaEn);
export const fiu = () => tocar(fiuEn);
