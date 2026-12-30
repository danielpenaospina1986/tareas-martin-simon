// Capa de datos. Todo es un mapa de ruta -> documento ("ninos/martin/tareas/abc").
// Con configuración de Firebase vive en la nube; sin ella, en este navegador (modo prueba).
import { firebaseConfig } from "./firebase-config.js";

export const modoPrueba = !firebaseConfig.apiKey;
export const nuevoId = () => Math.random().toString(36).slice(2, 12);
export const iso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const sumarDias = (f, n) => { const d = new Date(f + "T12:00"); d.setDate(d.getDate() + n); return iso(d); };

export const NINOS = {
  martin: { nombre: "Martín", color: "martin", orden: 1 },
  simon: { nombre: "Simón", color: "simon", orden: 2 }
};
// Idioma con que arranca cada persona (cada una lo puede cambiar en su teléfono)
export const ADULTOS = { Daniel: "es", Natalia: "en", Chad: "en" };
export const IDIOMA_NINOS = "en";

// Claves fáciles de dictar: dos palabras y tres números, "tigre-luna-482"
const PALABRAS = "tigre luna sol mar nube rio loro gato perro pato oso lobo puma tren bote globo pizza mango limon coco uva pan queso taco robot nave cometa roca hoja flor arena nieve lava trueno viento fuego verde azul rojo dorado zorro panda koala delfin tiburon pulpo rana sapo buho halcon castor bisonte camello cebra piano tambor pelota patin cohete castillo bosque isla volcan playa".split(" ");
export function nuevaClave() {
  const [a, b, c] = crypto.getRandomValues(new Uint32Array(3));
  return `${PALABRAS[a % PALABRAS.length]}-${PALABRAS[b % PALABRAS.length]}-${100 + (c % 900)}`;
}
export const idClave = (c) => c.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

const SUBS = ["tareas", "hechos", "solicitudes", "ajustes"];
const FB = "https://www.gstatic.com/firebasejs/10.14.1/";

// Convierte el mapa plano en algo cómodo para las pantallas
export function armar(mapa) {
  const r = { ninos: [], codigos: [], dispositivos: [] };
  const lista = Object.entries(mapa);
  for (const [ruta, doc] of lista) {
    const p = ruta.split("/");
    if (p.length === 2) r[p[0]]?.push({ ...doc, id: p[1], ...(p[0] === "ninos" ? { tareas: [], hechos: [], solicitudes: [], ajustes: [] } : {}) });
  }
  for (const [ruta, doc] of lista) {
    const p = ruta.split("/");
    if (p.length === 4) r.ninos.find((n) => n.id === p[1])?.[p[2]]?.push({ ...doc, id: p[3] });
  }
  // La conexión con Alexa se guarda junto a las claves, que solo los adultos pueden listar
  r.alexa = r.codigos.find((c) => c.rol === "alexa") || null;
  r.codigos = r.codigos.filter((c) => c.rol !== "alexa");
  r.ninos.sort((a, b) => a.orden - b.orden);
  return r;
}

// ---------- Modo prueba ----------
function ejemplo() {
  const hoy = iso(), todos = [0, 1, 2, 3, 4, 5, 6], m = {};
  for (const [id, n] of Object.entries(NINOS)) m["ninos/" + id] = n;
  const tarea = (n, id, titulo, creditos, dias, hora = "") =>
    (m[`ninos/${n}/tareas/${id}`] = { titulo, creditos, dias, hora, desde: sumarDias(hoy, -6), hasta: "", excepto: [], por: "Daniel" });
  tarea("martin", "cama", "Make your bed", 1, todos, "08:00");
  tarea("martin", "leer", "Read for 20 minutes", 2, todos);
  tarea("martin", "mesa", "Clear the table", 1, todos, "19:00");
  tarea("simon", "cuarto", "Tidy your room", 2, todos);
  tarea("simon", "cama", "Make your bed", 1, todos, "08:00");
  tarea("simon", "basura", "Take out the trash", 1, [1, 3, 5], "18:00");
  const hecho = (n, id, f) => {
    const t = m[`ninos/${n}/tareas/${id}`];
    m[`ninos/${n}/hechos/${id}_${f}`] = { tarea: id, fecha: f, titulo: t.titulo, creditos: t.creditos, anulada: false, en: Date.now() - 864e5 };
  };
  hecho("martin", "leer", sumarDias(hoy, -1)); hecho("martin", "cama", sumarDias(hoy, -1)); hecho("martin", "leer", sumarDias(hoy, -2));
  hecho("martin", "cama", hoy);
  hecho("simon", "cuarto", sumarDias(hoy, -1)); hecho("simon", "cama", sumarDias(hoy, -1)); hecho("simon", "cama", hoy);
  m["ninos/simon/solicitudes/ej"] = { creditos: 2, para: "xbox", estado: "pendiente", en: Date.now() - 6e5, fecha: hoy };
  const clave = (c, d) => (m["codigos/" + idClave(c)] = { ...d, clave: c });
  Object.entries(ADULTOS).forEach(([quien, idioma], i) => clave(["mango-tren-318", "luna-coco-742", "puma-lava-506"][i], { rol: "adulto", quien, idioma }));
  clave("tigre-pizza-264", { rol: "nino", quien: "martin", idioma: IDIOMA_NINOS }); clave("robot-nieve-859", { rol: "nino", quien: "simon", idioma: IDIOMA_NINOS });
  return m;
}

function local() {
  const LLAVE = "tareas-prueba-v2";
  let mapa, avisar = () => {};
  try { mapa = JSON.parse(localStorage.getItem(LLAVE)); } catch (e) { /* sin almacenamiento */ }
  mapa ||= ejemplo();
  const listo = () => { try { localStorage.setItem(LLAVE, JSON.stringify(mapa)); } catch (e) { /* queda en memoria */ } avisar(mapa); };
  return {
    escuchar(cb) { avisar = cb; cb(mapa); return () => {}; },
    async poner(ruta, doc) { mapa = { ...mapa, [ruta]: { ...mapa[ruta], ...doc } }; listo(); },
    async borrar(ruta) { const { [ruta]: _, ...resto } = mapa; mapa = resto; listo(); },
    reiniciar() { mapa = ejemplo(); listo(); }
  };
}

// ---------- Firebase ----------
// "nombre" separa sesiones: la pantalla del iPad abre una por cada niño, con la clave de cada uno
async function nube(nombre) {
  const [{ initializeApp }, A, F] = await Promise.all(
    ["app", "auth", "firestore"].map((x) => import(`${FB}firebase-${x}.js`)));
  const app = nombre ? initializeApp(firebaseConfig, nombre) : initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() });
  const doc = (ruta) => F.doc(db, ruta);
  const leer = async (ruta) => { const d = await F.getDoc(doc(ruta)); return d.exists() ? d.data() : null; };

  // Quién es la persona que tiene la sesión abierta en este teléfono
  async function quien(u) {
    if (!u) return null;
    const d = await leer("dispositivos/" + u.uid);
    const c = d && await leer("codigos/" + d.codigo);
    return c && c.rol !== "alexa" ? { rol: c.rol, quien: c.quien, idioma: c.idioma, codigo: d.codigo } : null;
  }

  return {
    async sesion() { await auth.authStateReady(); return quien(auth.currentUser); },
    // Devuelve null si la clave no existe
    async entrar(codigo) {
      if (!auth.currentUser) await A.signInAnonymously(auth);
      if (!codigo || !await leer("codigos/" + codigo)) return null;
      await F.setDoc(doc("dispositivos/" + auth.currentUser.uid), { codigo, en: Date.now() });
      return quien(auth.currentUser);
    },
    salir: () => A.signOut(auth),
    escuchar(cb, quienSoy, fallo) {
      const mapa = {}, faltan = new Set(), cierres = new Map();
      const pintar = () => { if (!faltan.size) cb({ ...mapa }); };
      const coleccion = (ruta, alCambiar) => {
        if (cierres.has(ruta)) return;
        faltan.add(ruta);
        cierres.set(ruta, F.onSnapshot(F.collection(db, ruta), (s) => {
          const nivel = ruta.split("/").length + 1;
          for (const k of Object.keys(mapa)) if (k.startsWith(ruta + "/") && k.split("/").length === nivel) delete mapa[k];
          s.forEach((d) => { mapa[`${ruta}/${d.id}`] = d.data(); });
          alCambiar?.(s.docs.map((d) => d.id));
          faltan.delete(ruta); pintar();
        }, fallo));
      };
      const deNino = (n) => SUBS.forEach((x) => coleccion(`ninos/${n}/${x}`));
      if (quienSoy.rol === "adulto") {
        coleccion("ninos", (ids) => ids.forEach(deNino));
        ["codigos", "dispositivos"].forEach((c) => coleccion(c));
      } else {
        const r = "ninos/" + quienSoy.quien;
        faltan.add(r);
        cierres.set(r, F.onSnapshot(doc(r), (d) => { if (d.exists()) mapa[r] = d.data(); faltan.delete(r); pintar(); }, fallo));
        deNino(quienSoy.quien);
      }
      return () => cierres.forEach((c) => c());
    },
    poner: (ruta, d) => F.setDoc(doc(ruta), d, { merge: true }),
    borrar: (ruta) => F.deleteDoc(doc(ruta))
  };
}

export const abrir = (nombre) => (modoPrueba ? local() : nube(nombre));
