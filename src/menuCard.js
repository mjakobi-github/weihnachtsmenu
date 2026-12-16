// Die lesbare Menükarte als HTML (Seite und Editor-Vorschau nutzen sie gemeinsam).
const CORNER_SVG = `<svg viewBox="0 0 46 46" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M3 43C3 18 8 6 22 4c9-1 16 0 21-1"/><path d="M10 30c0-14 9-17 14-12 3 3 0 7-3 5"/><path d="M30 10C16 10 12 19 16 24"/><circle cx="7" cy="7" r="2" fill="currentColor" stroke="none"/></svg>`;
const DIVIDER_SVG = `<svg class="divider" viewBox="0 0 150 22" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="M63 11c-9-6-17 6-27 0H4M87 11c9-6 17 6 27 0h32"/><circle cx="48" cy="8.5" r="3.4"/><circle cx="102" cy="8.5" r="3.4"/><path d="M75 4l5 7-5 7-5-7z" fill="currentColor"/></svg>`;
const DOTS_SVG = `<svg class="divider small" viewBox="0 0 70 12" fill="currentColor"><circle cx="23" cy="6" r="1.8"/><circle cx="35" cy="6" r="2.6"/><circle cx="47" cy="6" r="1.8"/></svg>`;

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function buildMenuCardHTML(menu, guest, { example = false, editorHref = './editor.html' } = {}) {
  let html = ['tl', 'tr', 'bl', 'br'].map((c) => `<span class="corner ${c}">${CORNER_SVG}</span>`).join('');
  if (example) html += `<p class="m-example">Beispielmenü · <a href="${esc(editorHref)}">eigenes erstellen</a></p>`;
  if (menu.kicker) html += `<p class="m-kicker">${esc(menu.kicker)}</p>`;
  html += `<h2>${esc(menu.title)}</h2>`;
  if (menu.date) html += `<p class="m-date">${esc(menu.date)}</p>`;
  if (guest) html += `<p class="m-guest">für ${esc(guest)}</p>`;
  html += DIVIDER_SVG;
  menu.courses.forEach((c, i) => {
    if (i > 0) html += DOTS_SVG;
    html += `<section class="course">`;
    if (c.label) html += `<h3>${esc(c.label)}</h3>`;
    if (c.dish) html += `<p class="dish">${esc(c.dish)}</p>`;
    if (c.desc) html += `<p class="desc">${esc(c.desc)}</p>`;
    if (c.tag) html += `<span class="tag">${esc(c.tag)}</span>`;
    if (c.alt) html += `<p class="alt">${esc(c.alt)}</p>`;
    if (c.wine) html += `<p class="wine">${esc(c.wine)}</p>`;
    html += `</section>`;
  });
  html += DIVIDER_SVG;
  if (menu.footer) html += `<p class="m-footer">${esc(menu.footer)}</p>`;
  if (menu.footnote) html += `<p class="m-footnote">${esc(menu.footnote)}</p>`;
  return html;
}
