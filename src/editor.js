import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/im-fell-english/400.css';
import '@fontsource/im-fell-english/400-italic.css';
import '@fontsource/im-fell-english-sc/400.css';
import '@fontsource/pinyon-script/400.css';
import './menuCard.css';
import './editor.css';

import QRCode from 'qrcode';
import { encodeMenu, decodeMenu, menuParam, normalizeMenu } from './menuSource.js';
import { buildMenuCardHTML } from './menuCard.js';
import EXAMPLE_MENU from '../public/menu.json';

const DRAFT_KEY = 'weihnachtsmenue.entwurf';
const HEAD_FIELDS = ['kicker', 'title', 'date', 'footer', 'footnote', 'monogramm', 'gast'];
const COURSE_FIELDS = ['label', 'dish', 'desc', 'alt', 'wine', 'tag'];
// Druckgröße: 0,6 mm pro Punkt, damit es auch bei Kerzenlicht scannt
const MM_PER_MODULE = 0.6;
const TOO_DENSE = 105; // ab hier (Version 23+) lieber verschicken statt drucken

const $ = (id) => document.getElementById(id);
const form = $('form');
const coursesEl = $('courses');
const tpl = $('courseTpl');

// ---------------------------------------------------------------- Formular ↔ Daten
function addCourse(c = {}) {
  const node = tpl.content.firstElementChild.cloneNode(true);
  for (const f of COURSE_FIELDS) node.querySelector(`[data-f="${f}"]`).value = c[f] || '';
  coursesEl.appendChild(node);
  renumber();
  return node;
}
function renumber() {
  [...coursesEl.children].forEach((n, i, all) => {
    n.querySelector('.ed-num').textContent = `${i + 1}. Gang`;
    n.querySelector('[data-act="up"]').disabled = i === 0;
    n.querySelector('[data-act="down"]').disabled = i === all.length - 1;
  });
  $('addCourse').hidden = coursesEl.children.length >= 12;
}
function fill(data) {
  const d = normalizeMenu(data);
  const flat = { ...d.menu, monogramm: d.monogram, gast: d.guest };
  for (const f of HEAD_FIELDS) form.elements[f].value = flat[f] || '';
  coursesEl.innerHTML = '';
  d.menu.courses.forEach(addCourse);
  if (!d.menu.courses.length) addCourse();
}
function collect() {
  const data = {};
  for (const f of HEAD_FIELDS) {
    const v = form.elements[f].value.trim();
    if (v) data[f] = v;
  }
  data.courses = [...coursesEl.children].map((n) => {
    const c = {};
    for (const f of COURSE_FIELDS) {
      const v = n.querySelector(`[data-f="${f}"]`).value.trim();
      if (v) c[f] = v;
    }
    return c;
  }).filter((c) => Object.keys(c).length);
  return data;
}

// ---------------------------------------------------------------- Ausgabe
let current = { link: '', editLink: '', data: null };
let runId = 0;

async function update() {
  const id = ++runId;
  const data = collect();
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch { /* egal */ }

  const n = normalizeMenu(data);
  $('preview').innerHTML = buildMenuCardHTML(n.menu, n.guest);

  const code = await encodeMenu(data);
  if (id !== runId) return;
  const link = new URL(`./#m=${code}`, location.href).href;
  const editUrl = new URL(location.href);
  editUrl.hash = '';
  editUrl.searchParams.set('menu', code);
  const editLink = editUrl.href;
  current = { link, editLink, data };
  history.replaceState(null, '', editLink);
  $('link').value = link;
  $('openLink').href = link;

  const qr = QRCode.create(link, { errorCorrectionLevel: 'L' });
  const size = qr.modules.size;
  $('qr').innerHTML = await QRCode.toString(link, {
    type: 'svg', margin: 2, errorCorrectionLevel: 'L', color: { dark: '#2b1a10', light: '#f1e6cc' },
  });
  const cm = Math.max(3, Math.ceil(((size + 4) * MM_PER_MODULE) / 10));
  const info = $('qrInfo');
  info.className = 'ed-info';
  if (size >= TOO_DENSE) {
    info.classList.add('bad');
    info.textContent = `${link.length} Zeichen – der QR-Code wird zu dicht für eine Tischkarte. `
      + 'Den Link lieber verschicken, oder das Menü als menu.json auf den eigenen Server legen (kurzer QR-Code).';
  } else {
    if (cm >= 6) info.classList.add('warn');
    info.textContent = `${link.length} Zeichen · ${size} × ${size} Punkte · beim Drucken mindestens ${cm} cm breit.`;
  }
}

let timer = 0;
const schedule = () => { clearTimeout(timer); timer = setTimeout(update, 180); };

// ---------------------------------------------------------------- Bedienung
form.addEventListener('input', schedule);
$('addCourse').addEventListener('click', () => {
  addCourse().querySelector('input').focus();
  schedule();
});
coursesEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const node = btn.closest('.ed-course');
  const act = btn.dataset.act;
  if (act === 'del') node.remove();
  if (act === 'up' && node.previousElementSibling) coursesEl.insertBefore(node, node.previousElementSibling);
  if (act === 'down' && node.nextElementSibling) coursesEl.insertBefore(node.nextElementSibling, node);
  if (!coursesEl.children.length) addCourse();
  renumber();
  schedule();
});

function flash(btn, text) {
  const old = btn.textContent;
  btn.textContent = text;
  setTimeout(() => { btn.textContent = old; }, 1600);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* Fallback */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}
$('copyBtn').addEventListener('click', async (e) => {
  await copy(current.link);
  flash(e.currentTarget, 'Kopiert ✓');
});
$('editBtn').addEventListener('click', async (e) => {
  await copy(current.editLink);
  flash(e.currentTarget, 'Kopiert ✓');
});
if (navigator.share) {
  $('shareBtn').hidden = false;
  $('shareBtn').addEventListener('click', () => {
    navigator.share({ title: current.data?.title || 'Menü', url: current.link }).catch(() => {});
  });
}
function download(name, href) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
$('pngBtn').addEventListener('click', async () => {
  const url = await QRCode.toDataURL(current.link, {
    errorCorrectionLevel: 'L', width: 1200, margin: 3, color: { dark: '#2b1a10', light: '#f1e6cc' },
  });
  download('menue-qr.png', url);
});
$('jsonBtn').addEventListener('click', () => {
  const json = JSON.stringify({ beispiel: false, ...current.data }, null, 2) + '\n';
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  download('menu.json', url);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});

// ---------------------------------------------------------------- Start
async function start() {
  let data = null;
  // Menü aus dem Link: editor.html?menu=… (Bearbeitungslink) oder editor.html#m=… (wie der Gästelink)
  const param = new URLSearchParams(location.search).get('menu') || menuParam(location.hash);
  if (param) { try { data = await decodeMenu(param); } catch { /* kaputt → weiter */ } }
  if (!data) { try { data = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { /* egal */ } }
  if (!data) {
    try {
      const res = await fetch('./menu.json', { cache: 'no-cache' });
      if (res.ok) data = await res.json();
    } catch { /* egal */ }
  }
  fill(data || EXAMPLE_MENU);
  await update();
}
start();
