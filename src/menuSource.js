// Woher kommt das Menü?
//   1. aus dem Link  (…/#m=1.xxxx)  – komprimiert, mit Prüfsumme
//   2. aus public/menu.json          – sofern es kein Beispielmenü ist („beispiel": true)
//   3. aus dem Speicher des Telefons (ein Link-Menü, das hier schon einmal geöffnet wurde, max. 48 h)
//   4. aus dem eingebauten Beispiel  – falls menu.json fehlt
// Ein kaputter Link zeigt nie ein Menü, sondern einen Hinweis.

export const STORE_KEY = 'weihnachtsmenue.link';
const MAX_AGE = 48 * 3600 * 1000;
const VERSION = '1';

const LIMITS = { kicker: 80, title: 60, date: 80, footer: 120, footnote: 240 };
const COURSE_LIMITS = { label: 40, dish: 120, desc: 240, alt: 240, wine: 120, tag: 30 };
const MAX_COURSES = 12;

const str = (v, max) => (v == null ? '' : String(v)).trim().slice(0, max);

/** Bringt beliebige Eingaben in die erwartete Form. */
export function normalizeMenu(data) {
  const d = data && typeof data === 'object' ? data : {};
  const menu = {};
  for (const [k, max] of Object.entries(LIMITS)) menu[k] = str(d[k], max);
  if (!menu.title) menu.title = 'Menü';
  menu.courses = (Array.isArray(d.courses) ? d.courses : [])
    .filter((c) => c && typeof c === 'object')
    .slice(0, MAX_COURSES)
    .map((c) => {
      const o = {};
      for (const [k, max] of Object.entries(COURSE_LIMITS)) o[k] = str(c[k], max);
      return o;
    });
  return {
    menu,
    monogram: str(d.monogramm ?? d.monogram, 2),
    guest: str(d.gast ?? d.guest, 32),
    example: d.beispiel === true,
  };
}

// ---------------------------------------------------------------- Kodierung
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

function fnv32(bytes) {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}
async function pipe(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
function toB64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new Error('kein base64url');
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Menüdaten → Text für den Link (ohne „#m="). */
export async function encodeMenu(data) {
  const json = enc.encode(JSON.stringify(data));
  const packed = await pipe(json, new CompressionStream('deflate-raw'));
  const out = new Uint8Array(4 + packed.length);
  new DataView(out.buffer).setUint32(0, fnv32(json));
  out.set(packed, 4);
  return `${VERSION}.${toB64url(out)}`;
}

/** Text aus dem Link → Menüdaten. Wirft bei jedem Defekt. */
export async function decodeMenu(text) {
  const dot = text.indexOf('.');
  if (dot < 1 || text.slice(0, dot) !== VERSION) throw new Error('unbekannte Version');
  const bytes = fromB64url(text.slice(dot + 1));
  if (bytes.length < 6) throw new Error('zu kurz');
  const sum = new DataView(bytes.buffer).getUint32(0);
  const json = await pipe(bytes.subarray(4), new DecompressionStream('deflate-raw'));
  if (fnv32(json) !== sum) throw new Error('Prüfsumme falsch');
  return JSON.parse(dec.decode(json));
}

/** Liest „m" aus einem Hash wie „#m=…&x=y". */
export function menuParam(hash) {
  return new URLSearchParams(String(hash || '').replace(/^#/, '')).get('m');
}

// ---------------------------------------------------------------- Auswahl
function readStored(storage, now) {
  try {
    const raw = storage?.getItem(STORE_KEY);
    if (!raw) return null;
    const { t, d } = JSON.parse(raw);
    return now - t < MAX_AGE ? d : null;
  } catch { return null; }
}
function writeStored(storage, data, now) {
  try { storage?.setItem(STORE_KEY, JSON.stringify({ t: now, d: data })); } catch { /* Speicher gesperrt */ }
}

/**
 * @returns {Promise<{menu, monogram, guest, source: 'link'|'stored'|'file'|'example', error?: 'broken'}>}
 */
export async function resolveMenu({ hash, loadFile, storage, now = Date.now(), fallback }) {
  const param = menuParam(hash);
  if (param != null) {
    try {
      const data = await decodeMenu(param);
      writeStored(storage, data, now);
      return { ...normalizeMenu(data), example: false, source: 'link' };
    } catch {
      return { menu: null, monogram: '', guest: '', source: 'link', error: 'broken' };
    }
  }
  // Ein echtes Menü aus der Datei hat Vorrang; das gespeicherte Link-Menü ersetzt nur das Beispiel.
  let file = null;
  try { file = await loadFile(); } catch { /* Datei fehlt */ }
  const r = normalizeMenu(file ?? fallback);
  if (!file) r.example = true;
  if (!r.example) return { ...r, source: 'file' };

  const stored = readStored(storage, now);
  if (stored) return { ...normalizeMenu(stored), example: false, source: 'stored' };
  return { ...r, source: 'example' };
}
