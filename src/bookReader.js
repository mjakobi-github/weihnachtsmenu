// Der aufgeschlagene Gedichtband als HTML: Einzelseite auf schmalen oder hochkant gehaltenen
// Bildschirmen, sonst Doppelseite; Blättern per Knopf, Pfeiltaste, Wischen oder Tipp an den Seitenrand.
import * as T from './textures.js';
import { PAGE_COUNT, pageHTML, firstOfView, step, tapTurn, swipeTurn } from './bookPages.js';

const $ = (id) => document.getElementById(id);

export function createBookReader({ onClose }) {
  const ui = { root: $('book'), spread: $('bookSpread'), left: $('bookLeft'), right: $('bookRight'), prev: $('bookPrev'), next: $('bookNext'), close: $('closeBookBtn') };
  let page = 0; // zuletzt gelesene Seite (bleibt beim Zuklappen gemerkt)
  let perView = 0;
  let view = 0;
  let open = false;
  let painted = false;
  let turning = null;

  // Doppelseite nur, wenn beide Seiten auch in der Höhe bequem Platz haben (nicht auf Handys quer)
  const wantPerView = () => (window.innerWidth >= 720 && window.innerHeight >= 540 && window.innerWidth > window.innerHeight ? 2 : 1);

  const fill = (el, p) => {
    const blank = p < 0 || p >= PAGE_COUNT;
    el.classList.toggle('blank', blank);
    el.innerHTML = blank ? '' : pageHTML(p);
    el.scrollTop = 0;
  };

  const render = () => {
    ui.spread.classList.toggle('single', perView === 1);
    if (perView === 2) { fill(ui.left, view); fill(ui.right, view + 1); } else fill(ui.right, view);
    ui.prev.disabled = step(view, -1, perView) === view;
    ui.next.disabled = step(view, 1, perView) === view;
  };

  const layout = () => {
    const pv = wantPerView();
    if (pv === perView) return;
    perView = pv;
    view = firstOfView(page, perView);
    render();
  };

  const turn = (dir) => {
    if (!open || turning) return;
    const to = step(view, dir, perView);
    if (to === view) return;
    const cls = dir > 0 ? 'turn-next' : 'turn-prev';
    ui.spread.classList.add(cls);
    turning = setTimeout(() => {
      view = to;
      page = Math.max(0, view);
      render();
      ui.spread.classList.remove(cls);
      turning = null;
    }, 280);
    return true;
  };

  // Papier einmal malen, beim ersten Aufschlagen
  const paint = () => {
    if (painted) return;
    painted = true;
    const paper = T.paperCanvas(460, 650, { color: '#efe4c8', seed: 77, edge: 0.12 });
    const url = `url(${paper.toDataURL('image/jpeg', 0.84)})`;
    ui.left.style.backgroundImage = ui.right.style.backgroundImage = url;
  };

  ui.prev.addEventListener('click', () => turn(-1));
  ui.next.addEventListener('click', () => turn(1));
  ui.close.addEventListener('click', () => open && onClose());
  // Tipp neben das Buch schließt es; Tipp ins äußere Fünftel einer Seite blättert
  ui.root.addEventListener('click', (e) => {
    if (swiped) { swiped = false; return; }
    if (!open || e.target.closest('.book-bar')) return;
    if (!e.target.closest('.book-spread')) { onClose(); return; }
    if (window.getSelection?.().toString()) return;
    const pg = e.target.closest('.book-page');
    if (!pg) return;
    const r = pg.getBoundingClientRect();
    const side = perView === 1 ? 'single' : pg === ui.left ? 'left' : 'right';
    const dir = tapTurn((e.clientX - r.left) / r.width, side);
    if (dir) turn(dir);
  });
  // Wischen (waagrecht; senkrecht scrollt eine lange Seite)
  let sx = null, sy = 0, swiped = false;
  ui.root.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; swiped = false; });
  ui.root.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    sx = null;
    const dir = swipeTurn(dx, dy, e.pointerType);
    if (dir) { swiped = true; turn(dir); }
    else if (Math.abs(dx) + Math.abs(dy) > 12) swiped = true; // Ziehen, Markieren oder Scrollen ist kein Tipp
  });
  window.addEventListener('resize', () => open && layout());

  return {
    get isOpen() { return open; },
    show() {
      paint();
      open = true;
      perView = 0;
      layout();
      ui.root.setAttribute('aria-hidden', 'false');
      ui.root.classList.add('visible');
    },
    hide() {
      open = false;
      // Fokus nicht auf einem ausgeblendeten Knopf lassen (sonst gehen W A S D im Sessel ins Leere)
      if (ui.root.contains(document.activeElement)) document.activeElement.blur();
      ui.root.setAttribute('aria-hidden', 'true');
      ui.root.classList.remove('visible');
    },
    turn,
  };
}
