// Recordatorios en voz alta por Alexa, a través de Voice Monkey (voicemonkey.io).
// La clave de acceso vive en la base de datos, donde solo la leen los adultos. Nunca en este repositorio.
const API = "https://api-v3.voicemonkey.io";

async function pedir(ruta, cuerpo) {
  let r;
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), 12000);
  try { r = await fetch(API + ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo), signal: corte.signal }); }
  catch (e) { throw new Error("SIN_RED"); }
  finally { clearTimeout(t); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(r.status === 401 ? "CLAVE" : d.error === "MONTHLY_QUOTA_EXCEEDED" ? "CUPO" : r.status === 429 ? "ESPERA" : "OTRO");
  return d;
}
const plano = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

export const parlantes = async (token) => ((await pedir("/devices", { token })).data || []).filter((d) => d.capability === "speakers");
// "Martin Room" es el de Martín
export const deQuien = (lista, nombre) => lista.find((d) => plano(d.name).includes(plano(nombre)));
// < > & rompen el habla de Alexa
export const decir = (token, device, texto) => pedir("/announce", { token, device, speech: texto.replace(/&/g, " and ").replace(/[<>]/g, " ").slice(0, 600) });
