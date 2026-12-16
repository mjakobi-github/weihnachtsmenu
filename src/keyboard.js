// Eingeblendete Klaviatur am Pianino: zwei Oktaven plus Schluss-C, spielbar mit Fingern (mehrere gleichzeitig,
// auch gleitend über die Tasten), Maus und Computertastatur. Oktaven lassen sich verschieben.
import { isBlack, KEY_CODES, GERMAN_LABELS, noteForCode, shiftBase, BASE_MIN, BASE_MAX, noteName } from './pianoKeys.js';

const SPAN = 25; // Töne von C bis C zwei Oktaven höher

export function createKeyboard({ onNoteOn, onNoteOff }) {
  const root = document.createElement('div');
  root.className = 'piano-ui';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="piano-bar">
      <button type="button" class="round-btn piano-oct" data-dir="-1" aria-label="Eine Oktave tiefer">‹</button>
      <span class="piano-range"></span>
      <button type="button" class="round-btn piano-oct" data-dir="1" aria-label="Eine Oktave höher">›</button>
    </div>
    <div class="piano-keys" role="group" aria-label="Klaviatur"></div>`;
  document.body.appendChild(root);
  const keysEl = root.querySelector('.piano-keys');
  const rangeEl = root.querySelector('.piano-range');
  let base = 60;
  let active = false;
  const els = []; // Index 0 … SPAN-1 relativ zum Grundton

  // Tasten aufbauen: weiße als Spalten, schwarze darüber an der Fuge
  const whites = [];
  for (let i = 0; i < SPAN; i++) if (!isBlack(60 + i)) whites.push(i);
  const ww = 100 / whites.length;
  let wIndex = 0;
  for (let i = 0; i < SPAN; i++) {
    const el = document.createElement('div');
    const black = isBlack(60 + i);
    el.className = black ? 'pk black' : 'pk white';
    el.dataset.i = i;
    if (black) {
      el.style.left = `${wIndex * ww - ww * 0.31}%`;
      el.style.width = `${ww * 0.62}%`;
    } else {
      el.style.left = `${wIndex * ww}%`;
      el.style.width = `${ww}%`;
      wIndex++;
    }
    const label = document.createElement('span');
    label.className = 'pk-label';
    el.appendChild(label);
    keysEl.appendChild(el);
    els.push(el);
  }

  // Beschriftung mit den Computertasten (nur bei Tastatur und Maus); Layout wenn möglich vom Browser
  const fine = window.matchMedia?.('(pointer: fine)').matches;
  const labelFor = (code, layout) => {
    const l = layout?.get(code);
    return (l ? l.toUpperCase() : GERMAN_LABELS[code] || code.replace('Key', ''));
  };
  const applyLabels = (layout) => {
    for (const [code, off] of KEY_CODES) {
      const span = els[off]?.querySelector('.pk-label');
      if (span) span.textContent = fine ? labelFor(code, layout) : '';
    }
  };
  applyLabels(null);
  navigator.keyboard?.getLayoutMap?.().then(applyLabels).catch(() => {});

  const updateRange = () => {
    rangeEl.textContent = `${noteName(base)} – ${noteName(base + SPAN - 1)}`;
    root.querySelector('[data-dir="-1"]').disabled = base <= BASE_MIN;
    root.querySelector('[data-dir="1"]').disabled = base >= BASE_MAX;
  };
  updateRange();

  // gespielte Töne nach Quelle (Finger/Maus-Zeiger oder Taste), damit Loslassen den richtigen Ton beendet
  const holding = new Map(); // Quelle → midi
  const count = new Map(); // midi → wie viele Quellen halten ihn
  const down = (src, midi) => {
    if (holding.get(src) === midi) return;
    up(src);
    holding.set(src, midi);
    const n = (count.get(midi) || 0) + 1;
    count.set(midi, n);
    if (n === 1) onNoteOn(midi);
    mark(midi, true);
  };
  const up = (src) => {
    const midi = holding.get(src);
    if (midi === undefined) return;
    holding.delete(src);
    const n = (count.get(midi) || 1) - 1;
    if (n > 0) { count.set(midi, n); return; }
    count.delete(midi);
    onNoteOff(midi);
    mark(midi, false);
  };
  const mark = (midi, on) => {
    const el = els[midi - base];
    if (el) el.classList.toggle('down', on);
  };
  const releaseAll = () => { for (const src of [...holding.keys()]) up(src); };

  // Zeiger: Taste unter dem Finger bestimmen (auch beim Gleiten), schwarze liegen oben
  const keyAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.('.pk');
    return el && keysEl.contains(el) ? base + Number(el.dataset.i) : null;
  };
  keysEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    keysEl.setPointerCapture?.(e.pointerId);
    const m = keyAt(e.clientX, e.clientY);
    if (m !== null) down('p' + e.pointerId, m);
  });
  keysEl.addEventListener('pointermove', (e) => {
    const src = 'p' + e.pointerId;
    if (!holding.has(src)) return;
    const m = keyAt(e.clientX, e.clientY);
    if (m === null) up(src); else down(src, m);
  });
  const end = (e) => up('p' + e.pointerId);
  keysEl.addEventListener('pointerup', end);
  keysEl.addEventListener('pointercancel', end);
  keysEl.addEventListener('lostpointercapture', end);
  keysEl.addEventListener('contextmenu', (e) => e.preventDefault());

  const shift = (dir) => {
    const next = shiftBase(base, dir);
    if (next === base) return;
    releaseAll();
    base = next;
    updateRange();
  };
  for (const b of root.querySelectorAll('.piano-oct')) b.addEventListener('click', () => shift(Number(b.dataset.dir)));

  window.addEventListener('keydown', (e) => {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.code];
    if (dir) { // Pfeiltasten verschieben die Oktave
      if (!e.repeat) shift(dir);
      e.preventDefault();
      return;
    }
    const m = noteForCode(e.code, base);
    if (m === null) return;
    e.preventDefault();
    if (!e.repeat) down('k' + e.code, m);
  });
  window.addEventListener('keyup', (e) => up('k' + e.code));
  window.addEventListener('blur', releaseAll);

  return {
    show(on) {
      active = on;
      if (!on) releaseAll();
      root.classList.toggle('visible', on);
      root.setAttribute('aria-hidden', String(!on));
    },
    get active() { return active; },
  };
}
