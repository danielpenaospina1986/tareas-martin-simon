import { abrir, armar, iso, sumarDias, nuevoId, nuevaClave, idClave, modoPrueba, NINOS, ADULTOS, IDIOMA_NINOS } from "./datos.js";
import * as juego from "./juego.js";
import * as sonido from "./sonido.js";
import * as alexa from "./alexa.js";

const MIN = 15; // un crédito = 15 minutos
let lang = "es";
const L = (es, en) => (lang === "en" ? en : es);
const LOC = () => L("es", "en-US");
// En qué se pueden usar los créditos. Para agregar otra actividad, basta una línea aquí.
// El número es cuántos créditos cuesta cada bloque de 15 minutos; sin número, uno.
const ACTIVIDADES = { xbox: ["Xbox", "Xbox"], celular: ["Celular o tablet", "Phone or tablet"], vr: ["VR", "VR"], youtube: ["YouTube", "YouTube", 2], calle: ["Jugar en la calle con los amigos", "Playing outside with friends"] };
const precio = (k) => ACTIVIDADES[k]?.[2] || 1;
const act = (k) => (ACTIVIDADES[k] ? L(...ACTIVIDADES[k]) : k);
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DIAS = () => L("DLMMJVS", "SMTWTFS"), ORDEN = [1, 2, 3, 4, 5, 6, 0];
const nombreDia = (i) => new Date(2026, 0, 4 + i).toLocaleDateString(LOC(), { weekday: "long" });
const fecha = (f) => new Date(f + "T12:00");
const larga = (f) => f === iso() ? L("Hoy", "Today") : f === sumarDias(iso(), -1) ? L("Ayer", "Yesterday") : f === sumarDias(iso(), 1) ? L("Mañana", "Tomorrow")
  : fecha(f).toLocaleDateString(LOC(), { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
const hora = (h) => { const [a, b] = h.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")} ${a < 12 ? L("a. m.", "AM") : L("p. m.", "PM")}`; };
const tiempo = (c) => { const m = Math.abs(c) * MIN, h = Math.floor(m / 60); return (c < 0 ? "−" : "") + ([h && `${h} h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(" ")); };
const tiempoDe = (x) => tiempo(x.creditos / precio(x.para));
const cred = (n) => `${n} ${Math.abs(n) === 1 ? L("crédito", "credit") : L("créditos", "credits")}`;

let store, yo = null, D = armar({}), cerrar = () => {}, hayDatos = false, error = "";
// Pantalla compartida del iPad (/ipad/): los dos niños a la vez, cada lado con su propia sesión
const PANEL = document.documentElement.hasAttribute("data-panel");
const lados = Object.fromEntries((PANEL ? ["simon", "martin"] : []).map((id) => [id, { store: null, yo: null, mapa: {}, estado: "abriendo", error: "" }]));
const ui = { tab: "calendario", dia: iso(), mes: false, hoy: iso() };

// ---------- Cuentas ----------
const corta = (f) => fecha(f).toLocaleDateString(LOC(), { day: "numeric", month: "short" });
const toca = (t, f) => f >= t.desde && (!t.hasta || f <= t.hasta) && !(t.excepto || []).includes(f)
  && (t.dias.length ? t.dias.includes(fecha(f).getDay()) : f === t.desde);
const suma = (l) => l.reduce((a, x) => a + x.creditos, 0);
// Una tarea marcada "no la hizo" queda anulada y con multa: los créditos que perdió
const multas = (n) => n.hechos.filter((h) => h.anulada && h.multa).reduce((a, h) => a + h.multa, 0);
const saldo = (n) => suma(n.hechos.filter((h) => !h.anulada)) - multas(n) + suma(n.ajustes) - suma(n.solicitudes.filter((s) => s.estado !== "negada"));
function delDia(n, f) {
  const l = n.tareas.filter((t) => toca(t, f)).map((t) => ({ ...t, hecho: n.hechos.find((h) => h.id === `${t.id}_${f}`) }));
  // Lo que se hizo sigue apareciendo aunque la tarea ya no exista
  n.hechos.filter((h) => h.fecha === f && !l.some((t) => t.id === h.tarea)).forEach((h) => l.push({ id: h.tarea, titulo: h.titulo, creditos: h.creditos, hora: "", hecho: h, vieja: true }));
  return l.sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99") || a.titulo.localeCompare(b.titulo));
}

const CON_CARA = ["daniel", "natalia", "chad", "esteban"]; // adultos que tienen dibujo
const cara = (id) => { const k = String(id || "").toLowerCase(); return NINOS[id] ? `<img class="cara" src="iconos/cara-${id}.png" alt="" width="256" height="256">`
  : CON_CARA.includes(k) ? `<img class="cara redonda" src="iconos/${k}-180.png" alt="" width="180" height="180">` : ""; };

// ---------- Vencidas ----------
const ATRAS = 7; // días hacia atrás que se avisan y que un niño todavía puede marcar
// Tareas sin hacer de días pasados, o de hoy si ya pasó su hora. Una por tarea, con sus días.
function vencidas(n) {
  const ahora = new Date(), hm = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`, r = new Map();
  for (let i = 0; i <= ATRAS; i++) {
    const f = sumarDias(ui.hoy, -i);
    for (const t of delDia(n, f)) if (!t.hecho && (i || (t.hora && t.hora < hm))) r.has(t.id) ? r.get(t.id).dias.push(f) : r.set(t.id, { ...t, dias: [f] });
  }
  return [...r.values()];
}
const noHecha = (h) => "multa" in h ? L("No la hiciste", "Not done") + (h.multa ? `: −${cred(h.multa)}` : "") : L("Un adulto la quitó: no quedó hecha", "A grown-up undid it: not finished");
const cuando = (v) => v.dias.length > 1 ? `${v.dias.length} ${L("días", "days")}: ${v.dias.map((f) => f === ui.hoy ? L("hoy", "today") : fecha(f).toLocaleDateString(LOC(), { weekday: "short", day: "numeric" })).join(", ")}`
  : larga(v.dias[0]) + (v.hora ? ", " + hora(v.hora) : "");
// El recordatorio va en el idioma del niño, no en el del adulto
function recordatorio(n, l) {
  const mio = lang; lang = D.codigos.find((c) => c.quien === n.id)?.idioma || mio;
  const t = `${L("Hola", "Hi")} ${n.nombre}! ${L("Te falta hacer", "You still need to do")}:\n${l.map((v) => `- ${v.titulo} (${cuando(v)})`).join("\n")}`;
  lang = mio; return t;
}
const enlace = (n, l) => `sms:?&body=${encodeURIComponent(recordatorio(n, l))}`;
const conAlexa = (n) => D.alexa?.token && D.alexa.parlantes?.[n.id];
// Lo que dice el Echo, en el idioma del niño y sin fechas, que en voz alta estorban
function dicho(n, l) {
  const en = (D.codigos.find((c) => c.quien === n.id)?.idioma || lang) === "en", t = l.map((v) => v.titulo.trim().replace(/[.]+$/, ""));
  return en ? `${n.nombre}, a reminder. You still need to do ${t.length > 1 ? `${t.length} things` : "this"}: ${t.join(". ")}.` : `${n.nombre}, un recordatorio. Te falta hacer ${t.length > 1 ? `${t.length} cosas` : "esto"}: ${t.join(". ")}.`;
}
const falloAlexa = (e) => ({
  SIN_RED: L("No hubo conexión con Alexa. Intenta otra vez.", "Couldn't reach Alexa. Try again."),
  CLAVE: L("La clave de Voice Monkey ya no sirve. Conéctala otra vez en Familia.", "The Voice Monkey token no longer works. Connect it again in Family."),
  CUPO: L("Se acabaron los avisos gratis de este mes en Voice Monkey.", "This month's free Voice Monkey announcements are used up."),
  ESPERA: L("Demasiados avisos seguidos. Espera un momento.", "Too many announcements in a row. Wait a moment.")
})[e.message] || L("Alexa no pudo decirlo. Intenta otra vez.", "Alexa couldn't say it. Try again.");
const vAlexa = () => `<section><h2>Alexa</h2>${!D.alexa?.token ? `<p>${L("Para que el Echo de cada cuarto diga los recordatorios en voz alta. La clave se crea en app.voicemonkey.io/tokens con la cuenta de Natalia.", "Lets the Echo in each room say reminders out loud. Create the token at app.voicemonkey.io/tokens with Natalia's account.")}</p>
    <form data-f="alexa"><label for="al">${L("Clave de Voice Monkey (token)", "Voice Monkey token")}</label><input id="al" name="token" type="password" autocomplete="off" maxlength="300" required><button class="bot">${L("Conectar", "Connect")}</button></form>`
  : `<ul class="mov">${D.ninos.map((n) => `<li><span>${esc(n.nombre)}<small>${conAlexa(n) ? L("Listo", "Ready") + ": " + esc(conAlexa(n).nombre) : L("Falta probarlo", "Not tested yet")}</small></span><button class="bot" data-a="probarAlexa" data-n="${n.id}">${L("Probar", "Test")}</button></li>`).join("")}</ul><button class="txt" data-a="soltarAlexa">${L("Desconectar Alexa", "Disconnect Alexa")}</button>`}</section>`;
const vVencidas = () => {
  const l = D.ninos.map((n) => [n, vencidas(n)]).filter(([, v]) => v.length);
  return l.length ? `<section class="vencidas"><h2>${L("Tareas vencidas", "Overdue tasks")}</h2>${l.map(([n, v]) => `<div class="c-${n.color}"><div class="fila"><h3 class="con">${cara(n.id)}${esc(n.nombre)}</h3>${v.length > 1 ? `<span class="acc"><a class="txt" href="${enlace(n, v)}">${L("Recordarle todas", "Remind about all")}</a>${conAlexa(n) ? `<button class="txt" data-a="alexa" data-n="${n.id}">${L("Todas en Alexa", "All on Alexa")}</button>` : ""}</span>` : ""}</div>
    <ul>${v.map((t) => `<li><button class="ir" data-a="dia" data-f="${t.dias[0]}"><b>${esc(t.titulo)}</b><small>${esc(cuando(t))}</small></button><div class="par"><a class="bot naranja ${conAlexa(n) ? "" : "solo"}" href="${enlace(n, [t])}">${L("Recordarle", "Remind")}</a>${conAlexa(n) ? `<button class="bot morado" data-a="alexa" data-n="${n.id}" data-id="${t.id}">${L("Decir en Alexa", "Say on Alexa")}</button>` : ""}<button class="bot verde" data-a="sihizo" data-n="${n.id}" data-id="${t.id}">${L("Sí la hizo", "It's done")}</button><button class="bot no" data-a="nohizo" data-n="${n.id}" data-id="${t.id}">${L("No la hizo", "Not done")}</button></div></li>`).join("")}</ul></div>`).join("")}</section>` : "";
};
const queDias = (t, pregunta) => t.dias.length > 1 ? `<fieldset><legend>${pregunta}</legend>${t.dias.map((f) => `<label class="op"><input type="checkbox" name="dias" value="${f}" ${f === t.dias[0] ? "checked" : ""}><span>${f === ui.hoy ? L("Hoy", "Today") : fecha(f).toLocaleDateString(LOC(), { weekday: "short", day: "numeric" })}</span></label>`).join("")}</fieldset>` : `<input type="hidden" name="dias" value="${t.dias[0]}">`;
function hojaSiHizo(n, t) {
  abrirHoja(`<form data-f="sihizo" data-n="${n.id}" data-id="${t.id}"><h2 class="con">${cara(n.id)}${L("¿Aprobar tarea?", "Approve task?")}</h2>
    <p>${L(`${esc(n.nombre)} completó`, `${esc(n.nombre)} finished`)}: <b>${esc(t.titulo)}</b>${t.dias.length > 1 ? "" : ` (${esc(cuando(t))})`}</p>${queDias(t, L("¿Qué días la hizo?", "Which days?"))}
    <p class="sub">${L(`Gana ${cred(t.creditos)}, ${tiempo(t.creditos)}${t.dias.length > 1 ? ", por cada día" : ""}.`, `Earns ${cred(t.creditos)}, ${tiempo(t.creditos)}${t.dias.length > 1 ? ", for each day" : ""}.`)}</p>
    <div class="fila"><button class="gran verde">${L("Sí, aprobar", "Yes, approve")}</button><button type="button" class="gran claro" data-a="cerrar">${L("No", "No")}</button></div></form>`);
}
function hojaNoHizo(n, t) {
  abrirHoja(`<form data-f="nohizo" data-n="${n.id}" data-id="${t.id}"><h2>${L(`${esc(n.nombre)} no la hizo`, `${esc(n.nombre)} didn't do it`)}</h2><p>${esc(t.titulo)}${t.dias.length > 1 ? "" : ", " + esc(cuando(t))}</p>
    ${queDias(t, L("¿Qué días?", "Which days?"))}
    <label for="mu">${t.dias.length > 1 ? L("Créditos que pierde por cada día", "Credits lost for each day") : L("Créditos que pierde", "Credits lost")}</label><select id="mu" name="multa">${[0, 1, 2, 3, 4, 6, 8].map((c) => `<option value="${c}" ${c === t.creditos ? "selected" : ""}>${c ? `${cred(c)}, ${tiempo(c)}` : L("Ninguno, solo quitar la alerta", "None, just clear the alert")}</option>`).join("")}</select>
    <p class="sub">${L(`Ahora tiene ${cred(saldo(n))}.`, `${esc(n.nombre)} has ${cred(saldo(n))} now.`)}</p>
    <button class="gran peligro">${L("No la hizo", "Not done")}</button><button type="button" class="txt" data-a="cerrar">${L("Cancelar", "Cancel")}</button></form>`);
}

// ---------- Relojes: cada cuarto es un crédito ----------
const CUARTOS = ["M20 20V3A17 17 0 0 1 37 20Z", "M20 20H37A17 17 0 0 1 20 37Z", "M20 20V37A17 17 0 0 1 3 20Z", "M20 20H3A17 17 0 0 1 20 3Z"];
const reloj = (n) => `<svg class="reloj" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/>${CUARTOS.map((d, i) => `<path d="${d}" class="${i < n ? "si" : ""}"/>`).join("")}</svg>`;
function relojes(c, max = 6) {
  const total = Math.max(1, Math.ceil(c / 4)), ver = Math.min(total, max);
  let s = ""; for (let i = 0; i < ver; i++) s += reloj(Math.max(0, Math.min(4, c - i * 4)));
  return `<span class="relojes">${s}${total > ver ? `<b>+${total - ver}</b>` : ""}</span>`;
}

// ---------- Calendario ----------
function calendario(ninos, mes) {
  const f = fecha(ui.dia), lunes = (x) => sumarDias(x, -((fecha(x).getDay() + 6) % 7));
  const primero = iso(new Date(f.getFullYear(), f.getMonth(), 1)), ultimo = iso(new Date(f.getFullYear(), f.getMonth() + 1, 0));
  let d = lunes(mes ? primero : ui.dia); const fin = mes ? sumarDias(lunes(ultimo), 6) : sumarDias(d, 6);
  let celdas = "";
  for (; d <= fin; d = sumarDias(d, 1)) {
    const marcas = ninos.map((n) => {
      const l = delDia(n, d), h = l.filter((t) => t.hecho && !t.hecho.anulada).length;
      return l.length ? `<i class="m-${n.color}"><u style="width:${h / l.length * 100}%"></u></i>` : "";
    }).join("");
    celdas += `<button data-a="dia" data-f="${d}" class="${mes && d.slice(0, 7) !== ui.dia.slice(0, 7) ? "fuera" : ""} ${d === ui.hoy ? "hoy" : ""}" aria-pressed="${d === ui.dia}" aria-label="${esc(larga(d))}"><b>${+d.slice(8)}</b><span>${marcas}</span></button>`;
  }
  const titulo = f.toLocaleDateString(LOC(), { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());
  return `<section class="cal"><div class="cal-top"><h2>${titulo}</h2>
    <button class="ic" data-a="mover" data-n="-1" aria-label="${mes ? L("Mes anterior", "Previous month") : L("Semana anterior", "Previous week")}">‹</button>
    <button class="ic" data-a="mover" data-n="1" aria-label="${mes ? L("Mes siguiente", "Next month") : L("Semana siguiente", "Next week")}">›</button></div>
    <div class="dias">${ORDEN.map((i) => `<span>${DIAS()[i]}</span>`).join("")}</div><div class="rejilla">${celdas}</div>
    <div class="cal-pie">${ui.dia !== ui.hoy ? `<button class="txt" data-a="dia" data-f="${ui.hoy}">${L("Volver a hoy", "Back to today")}</button>` : ""}<button class="txt" data-a="mes">${mes ? L("Ver semana", "Show week") : L("Ver mes", "Show month")}</button></div></section>`;
}

// ---------- Pantallas ----------
const idiomas = () => `<button class="txt" data-a="idioma" lang="${L("en", "es")}">${L("English", "Español")}</button>`;
function vEntrar() {
  if (modoPrueba) return `<section class="entrar">${relojes(7)}<h1>${L("¿Quién va a entrar?", "Who is this?")}</h1>
    <p>${L("Versión de prueba: los datos son de ejemplo y se quedan en este teléfono.", "Test version: the data is made up and stays on this phone.")}</p>
    ${Object.entries(NINOS).map(([id, n]) => `<button class="gran f-${n.color}" data-a="soy" data-rol="nino" data-v="${id}"><span class="con cen">${cara(id)}${n.nombre}</span></button>`).join("")}
    ${Object.keys(ADULTOS).map((a) => `<button class="gran claro" data-a="soy" data-rol="adulto" data-v="${a}"><span class="con cen">${cara(a)}${a}</span></button>`).join("")}${idiomas()}</section>`;
  return `<section class="entrar">${relojes(7)}<h1>${L("Tareas y créditos", "Tasks and credits")}</h1>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
    <form data-f="codigo"><label for="codigo">${L("Tu clave", "Your key")}</label><input id="codigo" name="codigo" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40" placeholder="${L("palabra-palabra-123", "word-word-123")}" required><button class="gran f-simon">${L("Entrar", "Sign in")}</button></form>${idiomas()}</section>`;
}

function vNino(n) {
  const s = saldo(n), l = delDia(n, ui.dia), pend = n.solicitudes.filter((x) => x.estado === "pendiente").sort((a, b) => a.en - b.en);
  const resp = n.solicitudes.filter((x) => x.estado !== "pendiente" && x.fecha === ui.hoy).sort((a, b) => b.resuelta - a.resuelta)[0];
  const marcable = ui.dia <= ui.hoy && ui.dia >= sumarDias(ui.hoy, -ATRAS);
  const falta = l.filter((t) => !t.hecho).length;
  return `<div class="nino f-${n.color}"><header class="saldo"><div class="fila"><h1 class="con">${cara(n.id)}${L("Hola", "Hi")}, ${esc(n.nombre)}</h1><span class="acc">${idiomas()}<button class="txt" data-a="salir">${L("Salir", "Sign out")}</button></span></div>
    ${relojes(s)}<p class="cuanto"><strong>${tiempo(s)}</strong> ${s < 0 ? "" : L("para usar", "to spend")}<br>${s > 0 ? L(`Tienes ${cred(s)}. Cada uno vale ${MIN} minutos.`, `You have ${cred(s)}. Each one is worth ${MIN} minutes.`) : s < 0 ? L(`Debes ${cred(-s)}. Completa tareas para recuperarlos.`, `You owe ${cred(-s)}. Finish tasks to earn them back.`) : L(`Completa una tarea y ganas créditos de ${MIN} minutos.`, `Finish a task to earn ${MIN}-minute credits.`)}</p>
    <button class="gran sol" data-a="usar" ${s > 0 ? "" : "disabled"}>${L("Usar mis créditos", "Use my credits")}</button></header>
    <div class="cuerpo">
    ${pend.map((x) => `<section class="nota"><h2>${L("Pediste", "You asked for")} ${tiempoDe(x)}: ${esc(act(x.para))}</h2><p>${L("Falta que un adulto lo apruebe.", "Waiting for a grown-up to approve it.")}</p><div class="fila">
      <a class="bot" href="sms:?&body=${encodeURIComponent(L(`Hola, soy ${n.nombre}. Quiero usar ${cred(x.creditos)}: ${tiempoDe(x)}, ${act(x.para)}. ¿Me lo apruebas en la página?`, `Hi, it's ${n.nombre}. I want to use ${cred(x.creditos)}: ${tiempoDe(x)}, ${act(x.para)}. Can you approve it on the page?`))}">${L("Avisar por iMessage", "Tell them on iMessage")}</a>
      <button class="txt" data-a="cancelar" data-id="${x.id}">${L("Cancelar", "Cancel")}</button></div></section>`).join("")}
    ${resp ? `<section class="nota ${resp.estado}"><h2>${resp.estado === "aprobada" ? `${L("Aprobado", "Approved")}: ${tiempoDe(resp)}, ${esc(act(resp.para))}` : `${L("Esta vez no", "Not this time")}: ${tiempoDe(resp)}, ${esc(act(resp.para))}`}</h2><p>${L("Respondió", "Answered by")} ${esc(resp.por)}.${resp.estado === "negada" ? L(" Tus créditos siguen contigo.", " You keep your credits.") : ""}</p></section>` : ""}
    ${(() => { const p = n.hechos.filter((h) => h.anulada && h.multa && iso(new Date(h.en)) === ui.hoy); return p.length ? `<section class="nota"><h2>${L("Perdiste", "You lost")} ${cred(p.reduce((a, h) => a + h.multa, 0))}</h2><p>${L("No hiciste", "Not done")}: ${p.map((h) => `${esc(h.titulo)} (${L(larga(h.fecha).toLowerCase(), larga(h.fecha))})`).join(", ")}.</p></section>` : ""; })()}
    ${calendario([n], ui.mes)}
    <section><h2>${larga(ui.dia)}</h2>${l.length ? `<p class="sub">${falta ? L(`Te ${falta === 1 ? "falta" : "faltan"} ${falta}`, `${falta} to go`) : L("Completaste todo", "All done")}</p>` : ""}<ul class="tareas">
    ${l.map((t) => `<li><button class="tarea ${t.hecho ? (t.hecho.anulada ? "anulada" : "hecha") : ""}" data-a="marcar" data-id="${t.id}" ${marcable && !t.hecho?.anulada && !(t.vieja) ? "" : "disabled"} aria-pressed="${!!t.hecho}">
      <span class="caja" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 13l5 5L20 7"/></svg></span><span class="que"><b>${esc(t.titulo)}</b><small>${t.hecho?.anulada ? noHecha(t.hecho) : t.hora ? hora(t.hora) : L("Durante el día", "Any time")}</small></span><span class="vale">${relojes(t.creditos, 2)}<small>${tiempo(t.creditos)}</small></span></button></li>`).join("") || `<li class="vacio">${L("No hay tareas para este día.", "No tasks for this day.")}</li>`}</ul>
    ${l.length && ui.dia > ui.hoy ? `<p class="sub">${L("Las podrás marcar cuando llegue el día.", "You can check these off when the day comes.")}</p>` : ""}</section></div></div>`;
}

function vAdulto() {
  const pend = D.ninos.flatMap((n) => n.solicitudes.filter((s) => s.estado === "pendiente").map((s) => ({ ...s, n }))).sort((a, b) => a.en - b.en);
  const cuerpo = !D.ninos.length ? `<section class="nota"><h2>${L("Falta crear a la familia", "Set up the family")}</h2><p>${L("Se crean Martín, Simón, Natalia y Chad, cada uno con su clave.", "This adds Martín, Simón and the other adults, each with a key.")}</p><button class="gran f-simon" data-a="crear">${L("Crear a la familia", "Set up the family")}</button></section>`
    : { calendario: vCal, creditos: vCreditos, familia: vFamilia }[ui.tab]();
  return `<div class="adulto"><header class="fila"><h1 class="con">${cara(yo.quien)}${{ calendario: L("Tareas", "Tasks"), creditos: L("Créditos", "Credits"), familia: L("Familia", "Family") }[ui.tab]}</h1><span class="acc">${idiomas()}<button class="txt" data-a="salir">${L("Salir", "Sign out")} (${esc(yo.quien)})</button></span></header>
    <div class="cuerpo">${pend.map((s) => `<section class="pide f-${s.n.color}" data-id="${s.id}"><div class="con">${cara(s.n.id)}${relojes(s.creditos / precio(s.para), 3)}</div><h2>${esc(s.n.nombre)} ${L("quiere", "wants")} ${tiempoDe(s)}: ${esc(act(s.para))}</h2><p>${L(`Usa ${cred(s.creditos)}. Le quedarían ${saldo(s.n)}.`, `Uses ${cred(s.creditos)}, leaving ${saldo(s.n)}.`)}</p><div class="fila">
      <button class="gran verde" data-a="resolver" data-n="${s.n.id}" data-id="${s.id}" data-v="aprobada">${L("Aprobar", "Approve")}</button><button class="gran borde" data-a="resolver" data-n="${s.n.id}" data-id="${s.id}" data-v="negada">${L("No aprobar", "Don't approve")}</button></div></section>`).join("")}
    ${cuerpo}</div>
    <nav><i class="pastilla" style="left:calc(5px + (100% - 10px) / 3 * ${["calendario", "creditos", "familia"].indexOf(ui.tab)})"></i>${[["calendario", L("Tareas", "Tasks")], ["creditos", L("Créditos", "Credits")], ["familia", L("Familia", "Family")]].map(([k, v]) => `<button data-a="tab" data-v="${k}" aria-current="${ui.tab === k}">${v}</button>`).join("")}</nav></div>`;
}
const vCal = () => `${calendario(D.ninos, !ui.mes)}${vVencidas()}<div class="fila"><h2>${larga(ui.dia)}</h2><button class="bot" data-a="nueva">${L("Poner tarea", "Add task")}</button></div>
  <div class="dos">${D.ninos.map((n) => `<section class="col c-${n.color}"><h3 class="con">${cara(n.id)}${esc(n.nombre)}</h3><ul class="tareas">${delDia(n, ui.dia).map((t) => `<li><div class="tarea ${t.hecho ? (t.hecho.anulada ? "anulada" : "hecha") : ""}">
    <button class="caja" data-a="${t.hecho ? "editar" : "sihizo"}" data-n="${n.id}" data-id="${t.id}" data-f="${ui.dia}" aria-label="${esc(t.titulo)}: ${t.hecho ? L("ver", "open") : L("aprobar como hecha", "approve as done")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5L20 7"/></svg></button><button class="abrir" data-a="editar" data-n="${n.id}" data-id="${t.id}"><span class="que"><b>${esc(t.titulo)}</b><small>${t.hecho ? (t.hecho.anulada ? ("multa" in t.hecho ? L("No la hizo", "Not done") + (t.hecho.multa ? ` −${t.hecho.multa}` : "") : L("Anulada", "Undone")) : L("Hecha", "Done")) : L("Pendiente", "To do")}, ${t.hora ? hora(t.hora) : L("durante el día", "any time")}</small></span><span class="vale"><small>${cred(t.creditos)}</small></span></button></div></li>`).join("") || `<li class="vacio">${L("Sin tareas este día.", "No tasks this day.")}</li>`}</ul></section>`).join("")}</div>`;

const vCreditos = () => D.ninos.map((n) => {
  const s = saldo(n);
  const mov = [...n.hechos.filter((h) => !h.anulada).map((h) => ({ en: h.en, t: h.titulo, c: h.creditos })), ...n.ajustes.map((a) => ({ en: a.en, t: `${L("Ajuste de", "Adjusted by")} ${a.por}${a.nota ? ": " + a.nota : ""}`, c: a.creditos })),
    ...n.hechos.filter((h) => h.anulada && h.multa).map((h) => ({ en: h.en, t: `${L("No la hizo", "Not done")}: ${h.titulo}`, c: -h.multa })),
    ...n.solicitudes.filter((x) => x.estado === "aprobada").map((x) => ({ en: x.resuelta, t: `${act(x.para)}, ${L("aprobó", "approved by")} ${x.por}`, c: -x.creditos }))].sort((a, b) => b.en - a.en).slice(0, 12);
  return `<section class="c-${n.color} cuenta"><div class="fila"><h2 class="con">${cara(n.id)}${esc(n.nombre)}</h2><button class="bot" data-a="ajustar" data-n="${n.id}">${L("Dar o quitar", "Give or take")}</button></div>
    <div class="fila izq">${relojes(s)}<p><strong>${cred(s)}</strong><br>${tiempo(s)}</p></div>
    <ul class="mov">${mov.map((m) => `<li><span>${esc(m.t)}<small>${larga(iso(new Date(m.en)))}</small></span><b>${m.c > 0 ? "+" : ""}${m.c}</b></li>`).join("") || `<li class="vacio">${L("Aún no hay movimientos.", "Nothing here yet.")}</li>`}</ul></section>`;
}).join("");

const vFamilia = () => `<p>${L("Cada quien escribe su clave una sola vez en su teléfono.", "Each person types their key once on their phone.")}</p>
  ${[...D.codigos].sort((a, b) => a.rol === b.rol ? a.quien.localeCompare(b.quien) : a.rol === "nino" ? -1 : 1).map((c) => {
    const n = D.dispositivos.filter((d) => d.codigo === c.id).length, mia = yo.codigo === c.id;
    return `<section class="${c.rol === "nino" ? "c-" + c.quien : ""}"><h2 class="con">${cara(c.quien)}${esc(NINOS[c.quien]?.nombre || c.quien)}</h2><p class="codigo">${esc(c.clave || c.id)}</p>
    <p class="sub">${c.rol === "adulto" ? L("Administrador", "Admin") + ", " : ""}${n} ${n === 1 ? L("aparato conectado", "device connected") : L("aparatos conectados", "devices connected")}</p>
    ${mia ? "" : `<div class="acc"><button class="txt" data-a="cambiar" data-id="${c.id}">${L("Cambiar clave", "Change key")}</button>${c.rol === "adulto" ? `<button class="txt rojo" data-a="quitar" data-id="${c.id}">${L("Quitar", "Remove")}</button>` : ""}</div>`}</section>`;
  }).join("")}
  <section><h2>${L("Agregar otro adulto", "Add another adult")}</h2><form data-f="adulto"><label for="an">${L("Nombre", "Name")}</label><input id="an" name="nombre" maxlength="30" required><button class="bot">${L("Crear clave", "Create key")}</button></form></section>
  ${vAlexa()}
  ${modoPrueba ? `<button class="txt" data-a="reiniciar">${L("Volver a los datos de ejemplo", "Reset the sample data")}</button>` : ""}`;

// Compara lo que había en pantalla con lo nuevo y anima solo lo que cambió, venga de este
// teléfono o de otro (por ejemplo, cuando un adulto aprueba una tarea desde el suyo).
let foto = null;
function retratar() {
  if (!(PANEL || (yo && hayDatos))) return null;
  const ninos = {};
  for (const n of D.ninos) {
    if (PANEL && lados[n.id]?.estado !== "listo") continue;
    const h = n.hechos.filter((x) => !x.anulada), hoy = delDia(n, ui.hoy);
    ninos[n.id] = { saldo: saldo(n), multas: multas(n), hechos: new Set(h.map((x) => x.id)), completo: hoy.length > 0 && hoy.every((t) => t.hecho && !t.hecho.anulada) };
  }
  return { quien: yo?.quien, tab: ui.tab, dia: ui.dia, mes: ui.mes, ninos, piden: new Set(D.ninos.flatMap((n) => n.solicitudes.filter((x) => x.estado === "pendiente").map((x) => x.id))) };
}
// La primera vez que al niño le aparece una tarea "no la hiciste": ventanita y silbido.
// Cada teléfono recuerda cuáles ya mostró, así que sale aunque la app estuviera cerrada.
let mostrando = null, vistas = [];
try { vistas = JSON.parse(localStorage.getItem("tareas-perdidas-vistas")) || []; } catch (e) { /* queda en memoria */ }
function revisarPerdidas() {
  if (PANEL || yo?.rol !== "nino" || !hayDatos || hoja.open || document.hidden) return;
  const n = D.ninos.find((x) => x.id === yo.quien);
  if (!n) return;
  const marca = (h) => `${n.id}/${h.id}/${h.en}`;
  const l = n.hechos.filter((h) => h.anulada && h.multa && Date.now() - h.en < 7 * 864e5 && !vistas.includes(marca(h))).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!l.length) return;
  mostrando = l.map(marca);
  const s = saldo(n);
  abrirHoja(`<div class="perdidas"><h2 class="con">${cara(n.id)}${L("Perdiste", "You lost")} ${cred(l.reduce((a, h) => a + h.multa, 0))}</h2>
    <ul class="mov">${l.map((h) => `<li><span>${esc(h.titulo)}<small>${L("No la hiciste", "Not done")}, ${L(larga(h.fecha).toLowerCase(), larga(h.fecha))}</small></span><b>−${h.multa}</b></li>`).join("")}</ul>
    <p>${s < 0 ? L(`Ahora debes ${cred(-s)}.`, `Now you owe ${cred(-s)}.`) : L(`Te quedan ${cred(s)}.`, `You have ${cred(s)} left.`)}</p>
    <button class="gran f-${n.color}" data-a="cerrar">${L("Entendido", "Got it")}</button></div>`);
  sonido.fiuPronto();
}
function pintar() {
  const a = foto;
  dibujar();
  const b = foto = retratar();
  revisarPerdidas();
  if (!a || !b || a.quien !== b.quien) return;
  const adulto = yo?.rol === "adulto";
  // En el teléfono del niño y en el iPad. En el del adulto suena al tocar el botón.
  if (!adulto) {
    const cambios = Object.keys(b.ninos).filter((k) => a.ninos[k]).map((k) => [a.ninos[k], b.ninos[k]]);
    if (cambios.some(([x, y]) => y.multas > x.multas)) { if (PANEL) sonido.fiu(); }
    else if (cambios.some(([x, y]) => y.saldo > x.saldo && [...y.hechos].some((h) => !x.hechos.has(h)))) sonido.caja();
  }
  if (!juego.animado()) return;
  const TABS = ["calendario", "creditos", "familia"];
  if (adulto && a.tab !== b.tab) juego.mover($(".pastilla"), (TABS.indexOf(a.tab) - TABS.indexOf(b.tab)) * 100);
  if (a.dia !== b.dia && a.mes === b.mes) {
    const corte = (f) => (adulto ? !ui.mes : ui.mes) ? f.slice(0, 7) : sumarDias(f, -((fecha(f).getDay() + 6) % 7));
    if (corte(a.dia) !== corte(b.dia)) juego.deslizar($(".rejilla"), b.dia > a.dia ? 40 : -40);
  }
  if (adulto) for (const e of document.querySelectorAll(".pide[data-id]")) if (!a.piden.has(e.dataset.id)) e.classList.add("llega");
  for (const n of D.ninos) {
    const x = a.ninos[n.id], y = b.ninos[n.id];
    if (!x || !y) continue;
    const filas = [...y.hechos].filter((id) => !x.hechos.has(id)).map((id) => {
      const [t, f] = [id.slice(0, -11), id.slice(-10)];
      return f === (PANEL ? ui.hoy : ui.dia) && document.querySelector(`.tarea [data-n="${n.id}"].caja[data-id="${t}"], .tarea[data-id="${t}"]${PANEL ? `[data-n="${n.id}"]` : ""}`)?.closest(".tarea");
    }).filter(Boolean);
    filas.forEach((e) => e.classList.add("recien"));
    if (adulto) { filas.forEach((e) => juego.estallar(...punto($(".caja", e)), 8, 46)); continue; }
    const zona = PANEL ? $(".l-" + n.id) : $(".nino"), marco = PANEL ? $(".resumen", zona) : $(".saldo"), rel = $(".relojes", marco), num = $("strong", marco), dif = y.saldo - x.saldo;
    if (dif > 0) {
      const espera = filas.length ? juego.volar($(".caja", filas[0]), [...rel.querySelectorAll(".reloj")].pop(), dif) : 120;
      juego.llenar(rel, num, x.saldo, y.saldo, tiempo, espera);
    } else if (dif < 0) { juego.negar(rel); juego.llenar(null, num, x.saldo, y.saldo, tiempo, 0); }
    if (y.completo && !x.completo) juego.celebrar(zona, 500);
  }
}
const punto = (e) => { const c = e.getBoundingClientRect(); return [c.left + c.width / 2, c.top + c.height / 2]; };
function dibujar() {
  ui.hoy = iso(); document.documentElement.lang = lang; document.documentElement.dataset.quien = PANEL ? "panel" : yo?.rol === "nino" ? yo.quien : "casa";
  const foco = document.activeElement?.id, viejos = PANEL || (foco && $("#app").contains(document.activeElement)) ? [...$("#app").querySelectorAll("input")].map((i) => [i.id, i.value]) : [];
  const altos = [...document.querySelectorAll("[data-lado]")].map((e) => [e.dataset.lado, e.scrollTop]);
  const nino = yo?.rol === "nino" && D.ninos.find((n) => n.id === yo.quien);
  $("#app").innerHTML = PANEL ? vPanel() : !yo ? vEntrar() : !hayDatos ? `<p class="cargando">${L("Abriendo el calendario…", "Opening the calendar…")}</p>` : yo.rol === "adulto" ? vAdulto()
    : nino ? vNino(nino) : `<p class="cargando">${L("Este aparato ya no está conectado.", "This device is no longer connected.")} <button class="txt" data-a="salir">${L("Entrar otra vez", "Sign in again")}</button></p>`;
  viejos.forEach(([id, v]) => { const e = document.getElementById(id); if (e) e.value = v; });
  altos.forEach(([k, y]) => { const e = $(`[data-lado="${k}"]`); if (e) e.scrollTop = y; });
  if (foco) document.getElementById(foco)?.focus();
  $("meta[name=theme-color]").content = nino ? (nino.color === "martin" ? "#c42626" : "#0079ae") : "#ffffff";
}
let reloj1; const aviso = (t) => { const a = $("#aviso"); a.textContent = t; a.className = "ver"; clearTimeout(reloj1); reloj1 = setTimeout(() => (a.className = ""), 3500); };

// ---------- Hojas ----------
const hoja = $("#hoja");
function abrirHoja(html) { hoja.innerHTML = html; hoja.showModal(); }
function hojaUsar(n) {
  const s = Math.min(saldo(n), 40);
  abrirHoja(`<form data-f="usar" class="f-${n.color} usar" data-saldo="${s}"><h2>${L("¿En qué los vas a usar?", "What are they for?")}</h2>
    <fieldset class="uno">${Object.keys(ACTIVIDADES).map((k, i) => `<label class="op"><input type="radio" name="para" value="${k}" ${i ? "" : "checked"} ${precio(k) > s ? "disabled" : ""}><span>${act(k)}${precio(k) > 1 ? `<small>${L(`${cred(precio(k))} por cada ${MIN} minutos`, `${cred(precio(k))} for every ${MIN} minutes`)}</small>` : ""}</span></label>`).join("")}</fieldset>
    <h2>${L("¿Cuánto tiempo?", "How much time?")}</h2><output id="dibujo"></output><p class="cuanto"><strong id="tt"></strong><br><span id="cuesta"></span></p>
    <div class="paso"><button type="button" data-a="paso" data-n="-1" aria-label="${L("Menos", "Less")}">−</button><button type="button" data-a="paso" data-n="1" aria-label="${L("Más", "More")}">+</button></div><input type="hidden" id="cuantos" value="1">
    <button class="gran sol">${L("Pedir permiso", "Ask permission")}</button><button type="button" class="txt" data-a="cerrar">${L("Cancelar", "Cancel")}</button></form>`);
  A.paso({ n: 0 });
}
function hojaTarea(n, t) {
  const h = t?.hecho, rep = t?.dias?.length ? (t.hasta ? "rango" : "semana") : "no";
  const ini = t?.desde || ui.dia, fin = t?.hasta || sumarDias(ini > ui.dia ? ini : ui.dia, 6);
  abrirHoja(`<form data-f="tarea" data-n="${n?.id || ""}" data-id="${t?.id || ""}"><h2>${t ? L("Tarea de ", "Task for ") + esc(n.nombre) : L("Nueva tarea", "New task")}</h2>
    ${h ? `<p>${h.anulada ? ("multa" in h ? L("No la hizo", "Not done") + (h.multa ? L(` y perdió ${cred(h.multa)}.`, `, lost ${cred(h.multa)}.`) : ".") : L("Anulada: no le da créditos.", "Undone: it earns no credits.")) : h.por ? L(`La aprobó ${esc(h.por)}: ganó ${cred(h.creditos)}.`, `Approved by ${esc(h.por)}: earned ${cred(h.creditos)}.`) : L(`La marcó como hecha y ganó ${cred(h.creditos)}.`, `Marked as done and earned ${cred(h.creditos)}.`)}</p><button type="button" class="bot" data-a="anular" data-n="${n.id}" data-id="${h.id}" data-v="${h.anulada ? "" : 1}">${h.anulada ? L("Sí la hizo: devolver créditos", "It was done: give credits back") : L("No la hizo: quitar créditos", "Not done: take credits back")}</button>${"multa" in h && h.anulada ? `<button type="button" class="txt" data-a="borrarMarca" data-n="${n.id}" data-id="${h.id}">${L("Deshacer: dejarla pendiente", "Undo: back to pending")}</button>` : ""}` : ""}
    ${t?.vieja ? "" : `${t ? "" : `<fieldset><legend>${L("¿Para quién?", "Who is it for?")}</legend>${D.ninos.map((x) => `<label class="op"><input type="checkbox" name="quien" value="${x.id}" ${D.ninos[0] === x ? "checked" : ""}><span class="con cen">${cara(x.id)}${esc(x.nombre)}</span></label>`).join("")}</fieldset>`}
    <label for="tt1">${L("¿Qué tiene que hacer?", "What needs doing?")}</label><input id="tt1" name="titulo" maxlength="80" value="${esc(t?.titulo)}" placeholder="${L("Tender la cama", "Make your bed")}" required>
    <label for="tc">${L(`Créditos (${MIN} minutos cada uno)`, `Credits (${MIN} minutes each)`)}</label><select id="tc" name="creditos">${[1, 2, 3, 4, 6, 8].map((c) => `<option value="${c}" ${c === (t?.creditos || 1) ? "selected" : ""}>${cred(c)}, ${tiempo(c)}</option>`).join("")}</select>
    <label for="th">${L("Hora (opcional)", "Time (optional)")}</label><input id="th" name="hora" type="time" value="${esc(t?.hora)}">
    <fieldset><legend>${L("¿Cuándo?", "When?")}</legend><label class="op"><input type="radio" name="rep" value="no" ${rep === "no" ? "checked" : ""}><span>${L("Solo un día", "One day")}</span></label><label class="op"><input type="radio" name="rep" value="semana" ${rep === "semana" ? "checked" : ""}><span>${L("Se repite", "Repeats")}</span></label><label class="op"><input type="radio" name="rep" value="rango" ${rep === "rango" ? "checked" : ""}><span>${L("Entre fechas", "Date range")}</span></label></fieldset>
    <div class="si-no"><label for="tf">${L("Día", "Day")}</label><input id="tf" name="desde" type="date" value="${t?.dias?.length ? ui.dia : t?.desde || ui.dia}" required></div>
    <div class="si-rango"><div><label for="ti">${L("Empieza", "Starts")}</label><input id="ti" name="ini" type="date" value="${ini}" required></div><div><label for="tz">${L("Termina", "Ends")}</label><input id="tz" name="fin" type="date" value="${fin}" required></div></div>
    <fieldset class="si-semana"><legend>${L("Días de la semana", "Days of the week")}</legend><div class="semana">${ORDEN.map((i) => `<label class="op"><input type="checkbox" name="dias" value="${i}" aria-label="${nombreDia(i)}" ${!t?.dias?.length || t.dias.includes(i) ? "checked" : ""}><span>${DIAS()[i]}</span></label>`).join("")}</div></fieldset>
    <button class="gran f-simon">${t ? L("Guardar cambios", "Save changes") : L("Poner tarea", "Add task")}</button>
    ${t ? `<div class="fila">${t.dias.length ? `<button type="button" class="txt rojo" data-a="qdia" data-n="${n.id}" data-id="${t.id}">${L("Quitar solo este día", "Remove this day only")}</button><button type="button" class="txt rojo" data-a="qtodo" data-n="${n.id}" data-id="${t.id}">${L("Quitar de aquí en adelante", "Remove from here on")}</button>` : `<button type="button" class="txt rojo" data-a="qtodo" data-n="${n.id}" data-id="${t.id}">${L("Quitar tarea", "Remove task")}</button>`}</div>` : ""}`}
    <button type="button" class="txt" data-a="cerrar">${L("Cerrar", "Close")}</button></form>`);
}
function hojaAjuste(n) {
  abrirHoja(`<form data-f="ajuste" data-n="${n.id}"><h2>${L("Créditos de", "Credits for")} ${esc(n.nombre)}</h2><fieldset><legend>${L("¿Qué quieres hacer?", "What do you want to do?")}</legend><label class="op"><input type="radio" name="s" value="1" checked><span>${L("Dar", "Give")}</span></label><label class="op"><input type="radio" name="s" value="-1"><span>${L("Quitar", "Take")}</span></label></fieldset>
    <label for="ax">${L("Créditos", "Credits")}</label><input id="ax" name="c" type="number" min="1" max="40" value="1" inputmode="numeric" required><label for="ay">${L("Motivo (opcional)", "Reason (optional)")}</label><input id="ay" name="nota" maxlength="60"><button class="gran f-simon">${L("Guardar", "Save")}</button><button type="button" class="txt" data-a="cerrar">${L("Cancelar", "Cancel")}</button></form>`);
}

// ---------- Pantalla del iPad ----------
const ahora = () => new Date().toLocaleTimeString(LOC(), { hour: "numeric", minute: "2-digit" });
function vLado(id) {
  const l = lados[id], n = l.estado === "listo" && D.ninos.find((x) => x.id === id), nombre = NINOS[id].nombre;
  let cuerpo;
  if (n) {
    const t = delDia(n, ui.hoy).filter((x) => !x.hecho?.anulada || x.hecho.multa), hechas = t.filter((x) => x.hecho && !x.hecho.anulada).length, s = saldo(n);
    cuerpo = `<div class="resumen">${relojes(s, 4)}<p><strong>${tiempo(s)}</strong><br>${cred(s)}</p></div>
      <div class="lista" data-lado="${id}"><h2>${!t.length ? L("Hoy no hay tareas", "No tasks today") : hechas === t.length ? L("¡Todo listo por hoy!", "All done for today!") : L(`${hechas} de ${t.length} hechas`, `${hechas} of ${t.length} done`)}</h2>
      <ul class="tareas">${t.map((x) => `<li><button class="tarea ${x.hecho ? (x.hecho.anulada ? "anulada" : "hecha") : ""}" data-a="marcar" data-n="${id}" data-id="${x.id}" aria-pressed="${!!x.hecho}" ${x.vieja || x.hecho?.anulada ? "disabled" : ""}><span class="caja" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 13l5 5L20 7"/></svg></span>
        <span class="que"><b>${esc(x.titulo)}</b><small>${x.hecho?.anulada ? noHecha(x.hecho) : x.hora ? hora(x.hora) : L("Durante el día", "Any time")}</small></span><span class="vale">${relojes(x.creditos, 2)}</span></button></li>`).join("")}</ul></div>`;
  } else if (l.estado === "clave") cuerpo = `<form class="lista" data-f="lado" data-n="${id}"><h2>${L(`Conectar a ${nombre}`, `Connect ${nombre}`)}</h2>${l.error ? `<p class="error" role="alert">${esc(l.error)}</p>` : ""}
      <label for="k-${id}">${L(`Clave de ${nombre}`, `${nombre}'s key`)}</label><input id="k-${id}" name="codigo" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40" placeholder="${L("palabra-palabra-123", "word-word-123")}" required><button class="gran sol">${L("Conectar", "Connect")}</button></form>`;
  else cuerpo = `<div class="lista"><p>${l.estado === "sinred" ? L("No hay conexión.", "No connection.") : L("Abriendo…", "Opening…")}</p>${l.estado === "sinred" ? `<button class="gran sol" data-a="reintentar">${L("Intentar otra vez", "Try again")}</button>` : ""}</div>`;
  return `<section class="lado l-${id}"><h1 class="con">${cara(id)}${nombre}</h1>${cuerpo}</section>`;
}
const vPanel = () => `<div class="panel"><header><p><strong id="reloj">${ahora()}</strong> ${fecha(ui.hoy).toLocaleDateString(LOC(), { weekday: "long", month: "long", day: "numeric" }).replace(/^./, (c) => c.toUpperCase())}</p><span class="acc">${idiomas()}${Object.values(lados).some((l) => l.yo) ? `<button class="txt" data-a="desconectar">${L("Desconectar", "Disconnect")}</button>` : ""}</span></header>
  <div class="lados">${Object.keys(lados).map(vLado).join("")}</div></div>`;
function conectar(id, q) {
  const l = lados[id]; l.yo = q; l.error = "";
  l.estado = q ? "abriendo" : "clave";
  if (q) l.store.escuchar((m) => { l.mapa = m; l.estado = "listo"; D = armar(Object.assign({}, ...Object.values(lados).map((x) => x.mapa))); pintar(); }, q,
    (e) => { console.error(e); if (e.code === "permission-denied") { l.yo = null; l.estado = "clave"; pintar(); } });
  pintar();
}
async function abrirPanel() {
  lang = elegido() || IDIOMA_NINOS; pintar();
  const uno = modoPrueba && await abrir();
  await Promise.all(Object.keys(lados).map(async (id) => {
    const l = lados[id];
    try { l.store = uno || await abrir("ipad-" + id); if (!uno) conectar(id, await l.store.sesion()); }
    catch (e) { console.error(e); l.estado = "sinred"; pintar(); }
  }));
  if (uno) uno.escuchar((m) => { D = armar(m); for (const l of Object.values(lados)) l.estado = "listo"; pintar(); });
  setInterval(() => { if (iso() !== ui.hoy && !hoja.open) return location.reload(); const e = $("#reloj"); if (e) e.textContent = ahora(); }, 15000);
}

hoja.addEventListener("close", () => {
  if (mostrando) { vistas = [...vistas, ...mostrando].slice(-100); mostrando = null; try { localStorage.setItem("tareas-perdidas-vistas", JSON.stringify(vistas)); } catch (e) { /* queda en memoria */ } }
  setTimeout(revisarPerdidas); // por si llegó otra mientras había una ventana abierta
});

// ---------- Acciones ----------
const hablo = {}; // para no mandar dos veces el mismo aviso por un doble toque
const nino = (id) => D.ninos.find((n) => n.id === id);
const tarea = (n, id) => nino(n).tareas.find((t) => t.id === id);
const guardarClave = (d) => { const clave = nuevaClave(); return store.poner("codigos/" + idClave(clave), { ...d, clave }); };
const elegido = () => { try { return localStorage.getItem("tareas-idioma"); } catch (e) { return null; } };
function entrar(q) {
  cerrar(); if (q) lang = (!modoPrueba && elegido()) || q.idioma || "es"; yo = q; hayDatos = false; error = ""; ui.dia = iso(); ui.mes = false; ui.tab = "calendario";
  if (q) cerrar = store.escuchar((m) => { D = armar(m); hayDatos = true; pintar(); }, q, (e) => { console.error(e); aviso(L("No se pudo leer el calendario. Revisa la conexión.", "Couldn't load the calendar. Check your connection.")); }) || (() => {});
  pintar(); scrollTo(0, 0);
}
const D0 = () => { let r; store.escuchar((m) => { r = armar(m); }); return r; }; // solo modo prueba
const A = {
  reintentar: () => location.reload(),
  desconectar: () => abrirHoja(`<h2>${L("¿Desconectar esta pantalla?", "Disconnect this screen?")}</h2><p>${L("Habrá que escribir otra vez las claves de los dos.", "Both keys will have to be typed again.")}</p><button class="gran f-simon" data-a="desconectarYa">${L("Desconectar", "Disconnect")}</button><button class="txt" data-a="cerrar">${L("Cancelar", "Cancel")}</button>`),
  desconectarYa: async () => { for (const l of Object.values(lados)) await l.store?.salir?.(); location.reload(); },
  soy: (d) => { const c = D0().codigos.find((x) => x.quien === d.v); entrar({ rol: d.rol, quien: d.v, idioma: c?.idioma || ADULTOS[d.v] || IDIOMA_NINOS, codigo: c?.id }); },
  idioma: () => { lang = L("en", "es"); try { localStorage.setItem("tareas-idioma", lang); } catch (e) { /* solo por ahora */ } pintar(); },
  salir: async () => { if (!modoPrueba && yo && !hoja.open) return abrirHoja(`<h2>${L("¿Salir?", "Sign out?")}</h2><p>${L("Para volver a entrar vas a necesitar tu clave.", "You will need your key to get back in.")}</p><button class="gran f-simon" data-a="salir">${L("Salir", "Sign out")}</button><button class="txt" data-a="cerrar">${L("Quedarme", "Stay")}</button>`); hoja.close(); entrar(null); await store.salir?.(); },
  cerrar: () => hoja.close(),
  tab: (d) => { ui.tab = d.v; pintar(); scrollTo(0, 0); },
  dia: (d) => { ui.dia = d.f; pintar(); },
  mes: () => { ui.mes = !ui.mes; pintar(); },
  mover: (d) => {
    if (yo.rol === "adulto" ? !ui.mes : ui.mes) { const f = fecha(ui.dia); ui.dia = iso(new Date(f.getFullYear(), f.getMonth() + +d.n, 1)); if (ui.dia.slice(0, 7) === ui.hoy.slice(0, 7)) ui.dia = ui.hoy; }
    else ui.dia = sumarDias(ui.dia, 7 * d.n);
    pintar();
  },
  marcar: async (d) => {
    if (PANEL) ui.dia = ui.hoy;
    const n = nino(d.n || yo.quien), store_ = PANEL ? lados[n.id].store || store : store, t = tarea(n.id, d.id), id = `${t.id}_${ui.dia}`, r = `ninos/${n.id}/hechos/${id}`;
    if (n.hechos.some((h) => h.id === id)) {
      if (saldo(n) < t.creditos) return aviso(L("Ya pediste esos créditos, no se puede desmarcar.", "You already used those credits, so it can't be undone."));
      return store_.borrar(r);
    }
    aviso(L(`Ganaste ${cred(t.creditos)}: ${tiempo(t.creditos)} más.`, `You earned ${cred(t.creditos)}: ${tiempo(t.creditos)} more.`));
    await store_.poner(r, { tarea: t.id, fecha: ui.dia, titulo: t.titulo, creditos: t.creditos, anulada: false, en: Date.now() });
  },
  usar: () => hojaUsar(nino(yo.quien)),
  paso: (d) => { // "cuantos" son bloques de 15 minutos
    const f = $("form.usar"), p = precio(f.para.value), max = Math.floor(f.dataset.saldo / p), antes = +$("#cuantos").value, v = Math.max(1, Math.min(max, antes + +d.n));
    $("#cuantos").value = v; $("#dibujo").innerHTML = relojes(v, 4); if (+d.n) (v === antes ? juego.negar : juego.saltar)($("#dibujo").firstElementChild); $("#tt").textContent = tiempo(v);
    $("#cuesta").textContent = L(`Cuesta ${cred(v * p)} de ${f.dataset.saldo}`, `Costs ${cred(v * p)} of ${f.dataset.saldo}`);
  },
  cancelar: (d) => store.borrar(`ninos/${yo.quien}/solicitudes/${d.id}`),
  resolver: async (d, b) => { const n = nino(d.n); if (d.v === "aprobada") juego.estallar(...punto(b), 14, 95); aviso(d.v === "aprobada" ? L(`Aprobaste el tiempo de ${n.nombre}.`, `Approved for ${n.nombre}.`) : L(`No lo aprobaste. ${n.nombre} conserva sus créditos.`, `Not approved. ${n.nombre} keeps the credits.`)); await store.poner(`ninos/${d.n}/solicitudes/${d.id}`, { estado: d.v, por: yo.quien, resuelta: Date.now(), fecha: iso() }); },
  alexa: async (d) => {
    const n = nino(d.n), l = vencidas(n).filter((t) => !d.id || t.id === d.id), p = conAlexa(n), k = `${d.n}/${d.id || ""}`;
    if (!l.length || !p) return pintar();
    if (Date.now() - (hablo[k] || 0) < 8000) return aviso(L("Ya va en camino.", "Already on its way."));
    hablo[k] = Date.now();
    aviso(L(`Enviando al Echo de ${n.nombre}…`, `Sending to ${n.nombre}'s Echo…`));
    try { await alexa.decir(D.alexa.token, p.id, dicho(n, l)); aviso(L(`Enviado al Echo de ${n.nombre}.`, `Sent to ${n.nombre}'s Echo.`)); }
    catch (e) { delete hablo[k]; aviso(falloAlexa(e)); }
  },
  // Voice Monkey no sabe si el Echo de verdad sonó: lo confirma quien está oyendo
  probarAlexa: async (d) => {
    const n = nino(d.n);
    aviso(L("Enviando la prueba…", "Sending the test…"));
    try {
      const p = alexa.deQuien(await alexa.parlantes(D.alexa.token), n.nombre);
      if (!p) return aviso(L(`En Voice Monkey no hay un parlante con el nombre de ${n.nombre}.`, `Voice Monkey has no speaker with ${n.nombre}'s name.`));
      await alexa.decir(D.alexa.token, p.id, `${n.nombre}, this is a test from your tasks app.`);
      abrirHoja(`<h2 class="con">${cara(n.id)}${L(`¿Habló el Echo de ${esc(n.nombre)}?`, `Did ${esc(n.nombre)}'s Echo speak?`)}</h2><p>${L("Puede tardar unos segundos.", "It can take a few seconds.")}</p><div class="fila"><button class="gran sol" data-a="hablo" data-n="${n.id}" data-id="${esc(p.id)}" data-v="${esc(p.name)}">${L("Sí", "Yes")}</button><button class="gran claro" data-a="hablo" data-n="${n.id}">${L("No", "No")}</button></div>`);
    } catch (e) { aviso(falloAlexa(e)); }
  },
  hablo: async (d) => {
    hoja.close();
    aviso(d.id ? L("Listo. Ya sale el botón en las vencidas.", "Ready. The button now shows on overdue tasks.") : L("Revisa la rutina en la app de Alexa y que el Echo no esté en No molestar.", "Check the routine in the Alexa app and that the Echo isn't on Do Not Disturb."));
    await store.poner("codigos/" + D.alexa.id, { parlantes: { ...D.alexa.parlantes, [d.n]: d.id ? { id: d.id, nombre: d.v } : null } });
  },
  soltarAlexa: () => store.borrar("codigos/" + D.alexa.id),
  nohizo: (d) => { const n = nino(d.n), t = vencidas(n).find((x) => x.id === d.id); if (t) hojaNoHizo(n, t); else pintar(); },
  sihizo: (d) => {
    const n = nino(d.n);
    if (d.f > ui.hoy) return aviso(L("Se puede aprobar cuando llegue el día.", "You can approve it when the day comes."));
    const t = d.f ? { ...tarea(n.id, d.id), dias: [d.f] } : vencidas(n).find((x) => x.id === d.id);
    if (t) hojaSiHizo(n, t); else pintar();
  },
  borrarMarca: async (d) => { hoja.close(); aviso(L("Quedó pendiente otra vez.", "Back to not done yet.")); await store.borrar(`ninos/${d.n}/hechos/${d.id}`); },
  nueva: () => hojaTarea(),
  editar: (d) => { const n = nino(d.n); hojaTarea(n, delDia(n, ui.dia).find((t) => t.id === d.id)); },
  anular: async (d) => { hoja.close(); await store.poner(`ninos/${d.n}/hechos/${d.id}`, { anulada: !!d.v, ...(d.v ? {} : { multa: 0 }) }); },
  qdia: async (d) => { hoja.close(); aviso(L("Tarea quitada de ese día.", "Removed for that day.")); await store.poner(`ninos/${d.n}/tareas/${d.id}`, { excepto: [...(tarea(d.n, d.id).excepto || []), ui.dia] }); },
  qtodo: async (d) => { const t = tarea(d.n, d.id), r = `ninos/${d.n}/tareas/${d.id}`; hoja.close(); aviso(L("Tarea quitada.", "Task removed.")); await (t.dias.length && t.desde < ui.dia ? store.poner(r, { hasta: sumarDias(ui.dia, -1) }) : store.borrar(r)); },
  ajustar: (d) => hojaAjuste(nino(d.n)),
  crear: async () => {
    for (const [id, n] of Object.entries(NINOS)) { await guardarClave({ rol: "nino", quien: id, idioma: IDIOMA_NINOS }); await store.poner("ninos/" + id, n); }
    for (const [quien, idioma] of Object.entries(ADULTOS)) if (!D.codigos.some((c) => c.quien === quien)) await guardarClave({ rol: "adulto", quien, idioma });
  },
  cambiar: async (d) => { const { id, clave, ...c } = D.codigos.find((x) => x.id === d.id); await guardarClave(c); await A.quitar(d); aviso(L("Clave nueva lista.", "New key ready.")); },
  quitar: async (d) => { const t = D.dispositivos.filter((x) => x.codigo === d.id); await store.borrar("codigos/" + d.id); for (const x of t) await store.borrar("dispositivos/" + x.id); },
  reiniciar: () => { store.reiniciar(); aviso(L("Volvieron los datos de ejemplo.", "Sample data restored.")); }
};
const F = {
  alexa: async (f, form) => {
    const token = f.get("token").trim();
    aviso(L("Conectando…", "Connecting…"));
    try { await alexa.parlantes(token); }
    catch (e) { return aviso(e.message === "CLAVE" ? L("Esa clave no sirve. Cópiala otra vez desde Voice Monkey.", "That token doesn't work. Copy it again from Voice Monkey.") : falloAlexa(e)); }
    form.reset();
    const id = "alexa" + [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await store.poner("codigos/" + id, { rol: "alexa", quien: "Alexa", token, parlantes: {} });
    aviso(L("Conectado. Ahora prueba cada parlante.", "Connected. Now test each speaker."));
  },
  lado: async (f, form) => {
    const id = form.dataset.n, l = lados[id];
    try {
      const q = await l.store.entrar(idClave(f.get("codigo")));
      if (q?.rol === "nino" && q.quien === id) return conectar(id, q);
      if (q) await l.store.salir();
      l.error = q ? L(`Esa no es la clave de ${NINOS[id].nombre}.`, `That isn't ${NINOS[id].nombre}'s key.`) : L("Esa clave no existe. Revísala con un adulto.", "That key doesn't exist. Check it with a grown-up.");
    } catch (e) { console.error(e); l.error = L("No se pudo entrar. Revisa la conexión.", "Couldn't sign in. Check your connection."); }
    pintar();
  },
  codigo: async (f) => {
    try { const q = await store.entrar(idClave(f.get("codigo"))); if (q) return entrar(q); error = L("Esa clave no existe. Revísala con un adulto.", "That key doesn't exist. Check it with a grown-up."); }
    catch (e) { console.error(e); error = L("No se pudo entrar. Revisa la conexión.", "Couldn't sign in. Check your connection."); }
    pintar();
  },
  usar: async (f) => { const para = f.get("para"), creditos = +$("#cuantos").value * precio(para); hoja.close(); aviso(L("Pedido enviado. Avísale a un adulto.", "Request sent. Let a grown-up know.")); await store.poner(`ninos/${yo.quien}/solicitudes/${nuevoId()}`, { creditos, para, estado: "pendiente", en: Date.now(), fecha: iso() }); },
  tarea: async (f, form) => {
    const n = form.dataset.n, id = form.dataset.id, quien = id ? [n] : f.getAll("quien"), rango = f.get("rep") === "rango", rep = rango || f.get("rep") === "semana", ini = f.get("ini"), fin = f.get("fin"), dias = rep ? f.getAll("dias").map(Number) : [];
    if (!quien.length) return aviso(L("Elige para quién es la tarea.", "Choose who the task is for."));
    if (rep && !dias.length) return aviso(L("Elige al menos un día de la semana.", "Choose at least one day."));
    if (rango && fin < ini) return aviso(L("La fecha final va después de la inicial.", "The end date must be after the start date."));
    if (rango) { let hay = false; for (let x = ini, k = 0; x <= fin && k < 7; x = sumarDias(x, 1), k++) hay ||= dias.includes(fecha(x).getDay()); if (!hay) return aviso(L("Ninguno de esos días de la semana cae entre las fechas.", "None of those weekdays fall between the dates.")); }
    const t = id && tarea(n, id), doc = { titulo: f.get("titulo").trim(), creditos: +f.get("creditos"), hora: f.get("hora"), dias };
    if (!doc.titulo) return aviso(L("Escribe qué tiene que hacer.", "Write what needs doing."));
    hoja.close(); aviso((id ? L("Cambios guardados", "Changes saved") : L("Tarea puesta", "Task added")) + (rango ? `: ${corta(ini)} ${L("al", "to")} ${corta(fin)}.` : "."));
    if (t) return store.poner(`ninos/${n}/tareas/${id}`, { ...doc, desde: rango ? ini : rep ? (t.dias.length ? t.desde : ui.dia) : f.get("desde"), hasta: rango ? fin : "", excepto: rep ? t.excepto || [] : [] });
    for (const q of quien) await store.poner(`ninos/${q}/tareas/${nuevoId()}`, { ...doc, desde: rango ? ini : rep ? ui.dia : f.get("desde"), hasta: rango ? fin : "", excepto: [], por: yo.quien });
  },
  sihizo: async (f, form) => {
    const n = nino(form.dataset.n), t = tarea(n.id, form.dataset.id), dias = f.getAll("dias");
    if (!dias.length) return aviso(L("Elige al menos un día.", "Choose at least one day."));
    hoja.close();
    const faltan = dias.filter((x) => !n.hechos.some((h) => h.id === `${t.id}_${x}`)), total = t.creditos * faltan.length;
    if (total) sonido.caja();
    aviso(total ? L(`Aprobada. ${n.nombre} ganó ${cred(total)}.`, `Approved. ${n.nombre} earned ${cred(total)}.`) : L("Ya estaba marcada.", "It was already done."));
    for (const x of faltan) await store.poner(`ninos/${n.id}/hechos/${t.id}_${x}`, { tarea: t.id, fecha: x, titulo: t.titulo, creditos: t.creditos, anulada: false, por: yo.quien, en: Date.now() });
  },
  nohizo: async (f, form) => {
    const n = nino(form.dataset.n), t = tarea(n.id, form.dataset.id), dias = f.getAll("dias"), multa = +f.get("multa");
    if (!dias.length) return aviso(L("Elige al menos un día.", "Choose at least one day."));
    hoja.close();
    // Si el niño la marcó mientras esta hoja estaba abierta, se respeta
    const faltan = dias.filter((x) => !n.hechos.some((h) => h.id === `${t.id}_${x}`)), total = multa * faltan.length;
    if (total) sonido.fiu();
    aviso(total ? L(`${n.nombre} perdió ${cred(total)}.`, `${n.nombre} lost ${cred(total)}.`) : L("Alerta quitada.", "Alert cleared."));
    for (const x of faltan) await store.poner(`ninos/${n.id}/hechos/${t.id}_${x}`, { tarea: t.id, fecha: x, titulo: t.titulo, creditos: t.creditos, anulada: true, multa, por: yo.quien, en: Date.now() });
  },
  ajuste: async (f, form) => { hoja.close(); aviso(L("Créditos actualizados.", "Credits updated.")); await store.poner(`ninos/${form.dataset.n}/ajustes/${nuevoId()}`, { creditos: +f.get("c") * +f.get("s"), nota: f.get("nota").trim(), por: yo.quien, en: Date.now() }); },
  adulto: async (f, form) => { const quien = f.get("nombre").trim(); if (!quien) return; form.reset(); await guardarClave({ rol: "adulto", quien, idioma: lang }); aviso(L(`Clave de ${quien} lista.`, `${quien}'s key is ready.`)); }
};
const fallo = (e) => { console.error(e); aviso(L("No se guardó. Revisa la conexión e intenta otra vez.", "Not saved. Check your connection and try again.")); };
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) Promise.resolve(A[b.dataset.a](b.dataset, b)).catch(fallo); else if (e.target === hoja) hoja.close(); });
document.addEventListener("change", (e) => {
  if (e.target.id === "ti" && e.target.value > $("#tz").value) $("#tz").value = e.target.value; // el final nunca queda antes del inicio
  if (e.target.name === "para") A.paso({ n: 0 }); });
document.addEventListener("submit", (e) => { e.preventDefault(); Promise.resolve(F[e.target.dataset.f](new FormData(e.target), e.target)).catch(fallo); });
// Safari solo muestra el botón hundido si la página escucha los toques
document.addEventListener("touchstart", () => {}, { passive: true });
// Una tarea con hora se vence mientras la pantalla está abierta
setInterval(() => { if (!document.hidden && !hoja.open && yo?.rol === "adulto" && hayDatos && ui.tab === "calendario") pintar(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) revisarPerdidas(); });
// Al volver a la app otro día, que "hoy" sea hoy
document.addEventListener("visibilitychange", () => { if (!document.hidden && ui.hoy !== iso()) { if (PANEL) return location.reload(); ui.dia = iso(); pintar(); } });

(async () => {
  if (PANEL) { if (!modoPrueba) navigator.serviceWorker?.register("sw.js").catch(() => {}); return abrirPanel(); }
  lang = elegido() || (/^es/i.test(navigator.language) ? "es" : "en");
  try { store = await abrir(); entrar(modoPrueba ? null : await store.sesion()); }
  catch (e) {
    console.error(e);
    if (store) { error = L("No hay conexión. Intenta otra vez.", "No connection. Try again."); yo = null; pintar(); }
    else $("#app").innerHTML = `<p class="cargando">${L("No se pudo abrir. Revisa la conexión y vuelve a entrar.", "Couldn't open. Check your connection and try again.")}</p>`;
  }
  if (!modoPrueba) navigator.serviceWorker?.register("sw.js").catch(() => {});
})();
