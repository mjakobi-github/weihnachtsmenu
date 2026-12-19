// Seiten des Gedichtbands und Blättern: Seite 0 ist das Titelblatt, danach je Seite ein Gedicht.
// Als Doppelseite steht das Titelblatt rechts allein (links der Vorsatz), wie in einem echten Buch;
// eine Ansicht wird durch ihre linke Seite bezeichnet (-1 = Vorsatz).
import { POEMS } from './poems.js';
import { esc } from './menuCard.js';

export const PAGE_COUNT = POEMS.length + 1;

const ORNAMENT = `<svg class="b-orn" viewBox="0 0 120 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"><path d="M50 8c-8-5-14 5-22 0H4M70 8c8-5 14 5 22 0h24"/><path d="M60 3l4 5-4 5-4-5z" fill="currentColor"/></svg>`;

export function pageHTML(page) {
  if (page === 0) {
    return `<div class="b-title"><p class="b-kicker">Vier</p><h2>Gedichte</h2>${ORNAMENT}<p class="b-sub">zur Weihnachtszeit</p></div>`;
  }
  const p = POEMS[page - 1];
  const stanzas = p.stanzas.map((s) => `<p class="stanza">${s.map((l) => `<span class="ln">${esc(l)}</span>`).join('')}</p>`).join('');
  return `<h3>${esc(p.title)}</h3><p class="poet">${esc(p.author)}</p><div class="poem">${stanzas}</div><p class="src">${esc(p.source)}</p><p class="folio">${page}</p>`;
}

export function firstOfView(page, perView) {
  if (perView === 1) return page;
  return page % 2 === 0 ? page - 1 : page;
}

export function step(view, dir, perView) {
  const first = perView === 1 ? 0 : -1;
  const last = firstOfView(PAGE_COUNT - 1, perView);
  return Math.min(last, Math.max(first, view + dir * perView));
}

// Tipp auf eine Seite: nur das äußere Fünftel blättert (links zurück, rechts weiter),
// side = 'left' | 'right' | 'single'; u = Lage innerhalb dieser Seite (0 … 1)
export function tapTurn(u, side) {
  if (u < 0.2 && side !== 'right') return -1;
  if (u > 0.8 && side !== 'left') return 1;
  return 0;
}

// Waagrechtes Wischen mit Finger oder Stift blättert; mit der Maus wird so Text markiert
export function swipeTurn(dx, dy, pointerType) {
  if (pointerType === 'mouse') return 0;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) return dx < 0 ? 1 : -1;
  return 0;
}
