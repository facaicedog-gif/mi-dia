// Mi día · widget para el iPhone (app Scriptable)
// Muestra lo próximo, los pendientes de «Hacer ya» y lo destacado. Sólo LEE: no cambia nada en Mi día.
// La llave se crea en Mi día → tu foto (arriba a la derecha) → «📱 Widget del iPhone». Se guarda en el llavero del
// iPhone (Keychain), no en este archivo. Si la desconectas en Mi día, el widget deja de mostrar tus datos.
// iOS decide cuándo refrescar el widget: más o menos cada 15 a 30 minutos.

const API = "https://hlnxrveoytobqrwrbdvi.supabase.co/functions/v1/midia";
const ABRIR = "https://atlas.veltrion.com.co/midia/";
const LLAVERO = "midia.widget.llave";
const AZUL1 = new Color("#0b1f5c"), AZUL2 = new Color("#1D4ED8"), ORO = new Color("#F5C451");
const BLANCO = Color.white(), SUAVE = new Color("#ffffff", 0.72), TENUE = new Color("#ffffff", 0.5);

const fm = FileManager.local();
const cache = fm.joinPath(fm.documentsDirectory(), "midia-widget.json");

// ---------- llave ----------
async function pedirLlave(msg) {
  const a = new Alert();
  a.title = "Conectar Mi día";
  a.message = msg || "Pega la llave que copiaste en Mi día (📱 Widget del iPhone).";
  a.addSecureTextField("mdw_…", "");
  a.addAction("Guardar");
  a.addCancelAction("Cancelar");
  if ((await a.presentAlert()) === -1) return null;
  const v = a.textFieldValue(0).trim();
  if (!/^mdw_[A-Za-z0-9_-]{40,60}$/.test(v)) return null;
  Keychain.set(LLAVERO, v);
  return v;
}
function llave() { return Keychain.contains(LLAVERO) ? Keychain.get(LLAVERO) : null; }

// ---------- datos ----------
async function leer(k) {
  const r = new Request(API);
  r.method = "POST";
  r.timeoutInterval = 15;
  r.headers = { "Content-Type": "application/json", Authorization: "Bearer " + k };
  r.body = JSON.stringify({ op: "widget" });
  let j = null;
  try { j = await r.loadJSON(); } catch (e) { j = null; }
  const code = r.response ? r.response.statusCode : 0;
  if (code === 200 && j && j.ok) { fm.writeString(cache, JSON.stringify(j)); return { j }; }
  if (code === 401) return { sinLlave: true, error: (j && j.error) || "Conecta el widget desde Mi día." };
  // sin señal o el servidor ocupado: lo último que se leyó, marcado como viejo
  if (fm.fileExists(cache)) { try { return { j: JSON.parse(fm.readString(cache)), viejo: true }; } catch (e) {} }
  return { error: (j && j.error) || "Sin conexión. Se intenta de nuevo en un rato." };
}

// ---------- formato ----------
function hora(iso) {
  if (!iso) return "";
  const d = new Date(iso), h = d.getHours(), m = d.getMinutes();
  const t = ((h % 12) || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " am" : " pm");
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const n = Math.round((dia - hoy) / 864e5);
  if (n === 0) return t;
  if (n === 1) return "mañana " + t;
  if (n < 0) return n === -1 ? "ayer" : "hace " + -n + " días";
  return ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getDay()] + " " + t;
}
const conHora = (x) => x.titulo + (x.hora ? " · " + hora(x.hora) : "");

function texto(stack, t, size, color, weight, lines) {
  const s = stack.addText(t);
  s.font = weight === "bold" ? Font.boldSystemFont(size) : weight === "semi" ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  s.textColor = color || BLANCO;
  s.lineLimit = lines || 1;
  return s;
}
function fondo(w) {
  const g = new LinearGradient();
  g.colors = [AZUL1, AZUL2];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
}

// ---------- tamaños ----------
function encabezado(w, j, viejo) {
  const h = w.addStack();
  h.centerAlignContent();
  texto(h, "Mi día", 13, ORO, "bold");
  h.addSpacer();
  const n = j.hacer_ya.total;
  texto(h, (viejo ? "⟳ " : "") + n + (n === 1 ? " para hacer ya" : " para hacer ya"), 11, SUAVE, "semi");
}
function bloqueProximo(w, j, grande) {
  const p = j.proximo;
  texto(w, "LO PRÓXIMO", 9, TENUE, "bold");
  w.addSpacer(2);
  if (!p) { texto(w, "Nada más con hora por hoy ✓", grande ? 16 : 14, BLANCO, "semi"); return; }
  texto(w, p.titulo, grande ? 18 : 15, BLANCO, "bold");
  texto(w, hora(p.hora), grande ? 14 : 12, ORO, "semi");
}
function bloqueDestacado(w, j, max) {
  for (const d of (j.destacado || []).slice(0, max)) {
    const s = w.addStack();
    s.backgroundColor = new Color("#ffffff", 0.12);
    s.cornerRadius = 8;
    s.setPadding(3, 7, 3, 7);
    texto(s, d.icono + " " + d.texto, 11, BLANCO, "semi");
    w.addSpacer(3);
  }
}
function bloqueHacerYa(w, j, max) {
  texto(w, "HACER YA", 9, TENUE, "bold");
  w.addSpacer(2);
  const l = j.hacer_ya.primeros.slice(0, max);
  if (!l.length) { texto(w, "Nada pendiente para hoy 🎉", 12, SUAVE); return; }
  for (const x of l) { texto(w, "• " + conHora(x), 12, BLANCO); w.addSpacer(2); }
  const resto = j.hacer_ya.total - l.length;
  if (resto > 0) texto(w, "y " + resto + " más", 11, TENUE);
}

function mediano(w, j, viejo) {
  encabezado(w, j, viejo);
  w.addSpacer(6);
  const fila = w.addStack();
  const izq = fila.addStack(); izq.layoutVertically(); izq.size = new Size(150, 0);
  bloqueProximo(izq, j, false);
  izq.addSpacer(6);
  bloqueDestacado(izq, j, 1);
  fila.addSpacer(10);
  const der = fila.addStack(); der.layoutVertically();
  bloqueHacerYa(der, j, 3);
}
function grande(w, j, viejo) {
  encabezado(w, j, viejo);
  w.addSpacer(10);
  bloqueProximo(w, j, true);
  w.addSpacer(10);
  if ((j.destacado || []).length) { texto(w, "DESTACADO", 9, TENUE, "bold"); w.addSpacer(3); bloqueDestacado(w, j, 3); w.addSpacer(6); }
  bloqueHacerYa(w, j, 6);
  w.addSpacer();
  texto(w, j.hoy_quedan ? "Te quedan " + j.hoy_quedan + " con hora hoy" : "Sin más horas hoy", 10, TENUE);
}
function pequeno(w, j, viejo) {
  texto(w, "Mi día", 12, ORO, "bold");
  w.addSpacer(4);
  bloqueProximo(w, j, false);
  w.addSpacer();
  texto(w, (viejo ? "⟳ " : "") + j.hacer_ya.total + " para hacer ya", 11, SUAVE, "semi");
}
// pantalla bloqueada: sólo la próxima cita (iOS la pinta en un solo color)
function bloqueo(w, j, fam) {
  const p = j.proximo;
  if (fam === "accessoryInline") { w.addText(p ? p.titulo + " · " + hora(p.hora) : "Mi día ✓"); return; }
  if (fam === "accessoryCircular") {
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    texto(s, p ? hora(p.hora).replace(/ (am|pm)$/, "") : "✓", 12, BLANCO, "bold");
    return;
  }
  texto(w, p ? hora(p.hora) : "Mi día", 12, BLANCO, "semi");
  texto(w, p ? p.titulo : "Nada más con hora por hoy", 14, BLANCO, "bold", 2);
}

function aviso(w, msg) {
  texto(w, "Mi día", 13, ORO, "bold");
  w.addSpacer(6);
  texto(w, msg, 12, BLANCO, "", 4);
}

// ---------- armar ----------
const fam = config.runsInWidget ? config.widgetFamily : "medium";
const enApp = config.runsInApp;
let k = llave();
if (!k && enApp) k = await pedirLlave();

const w = new ListWidget();
w.url = ABRIR;
w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);
const esBloqueo = /^accessory/.test(fam);
if (!esBloqueo) { fondo(w); w.setPadding(14, 14, 12, 14); }

if (!k) {
  esBloqueo ? w.addText("Conecta Mi día") : aviso(w, "Abre Scriptable, toca ▶ en «Mi día» y pega la llave de Mi día → 📱 Widget del iPhone.");
} else {
  let r = await leer(k);
  if (r.sinLlave && enApp) {
    const k2 = await pedirLlave("Esa llave ya no sirve (se desconectó o se creó otra). Pega la nueva.");
    if (k2) r = await leer(k2);
  }
  if (!r.j) esBloqueo ? w.addText("Mi día") : aviso(w, r.error);
  else if (esBloqueo) bloqueo(w, r.j, fam);
  else if (fam === "small") pequeno(w, r.j, r.viejo);
  else if (fam === "large" || fam === "extraLarge") grande(w, r.j, r.viejo);
  else mediano(w, r.j, r.viejo);
}

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
