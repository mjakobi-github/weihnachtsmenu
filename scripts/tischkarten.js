// Erzeugt druckbare Tischkarten mit persönlichem QR-Code.
//
//   npm run tischkarten -- http://192.168.1.10:8080/
//   npm run tischkarten -- http://192.168.1.10:8080/ --nfc --kurz menue.fritz.box
//
//   --nfc          Hinweis „oder Telefon hier auflegen“ (NFC-Sticker unter die Karte kleben)
//   --kurz <text>  kurze Adresse zum Abtippen, klein unter dem QR-Code
//
// Namen stehen in scripts/gaeste.txt (ein Name pro Zeile).
// Ergebnis: tischkarten.html im Projektordner → im Browser öffnen und drucken.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import QRCode from 'qrcode';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); if (i < 0) return null; args.splice(i, 1); return true; };
const option = (name) => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const nfc = flag('--nfc');
const shortUrl = option('--kurz');
const baseUrl = args[0];
if (!baseUrl) {
  console.error('Bitte die Adresse angeben, z. B.:\n  npm run tischkarten -- http://192.168.1.10:8080/');
  process.exit(1);
}
const listFile = join(root, 'scripts', 'gaeste.txt');
if (!existsSync(listFile)) {
  console.error('scripts/gaeste.txt fehlt (ein Name pro Zeile).');
  process.exit(1);
}
const names = readFileSync(listFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const font = (pkg, file) => `node_modules/@fontsource/${pkg}/files/${file}`;

const cards = [];
for (const name of names) {
  const url = new URL(baseUrl);
  url.searchParams.set('gast', name);
  const svg = await QRCode.toString(url.toString(), { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#2b1a10', light: '#0000' } });
  cards.push(`
  <div class="card">
    <div class="inner">
      <p class="kicker">Weihnachtsmahl</p>
      <h2>${esc(name)}</h2>
      <div class="qr">${svg}</div>
      <p class="hint">Bitte mit dem Telefon scannen${nfc ? '<br>oder das Telefon hier auflegen' : ''}<br>und den Brief öffnen</p>${shortUrl ? `
      <p class="short">${esc(shortUrl)}</p>` : ''}
    </div>
  </div>`);
}

const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Tischkarten</title>
<style>
@font-face { font-family: 'Pinyon Script'; src: url(${font('pinyon-script', 'pinyon-script-latin-400-normal.woff2')}); }
@font-face { font-family: 'IM Fell English SC'; src: url(${font('im-fell-english-sc', 'im-fell-english-sc-latin-400-normal.woff2')}); }
@font-face { font-family: 'Cormorant Garamond'; font-style: italic; src: url(${font('cormorant-garamond', 'cormorant-garamond-latin-400-italic.woff2')}); }
@page { size: A4; margin: 10mm; }
body { margin: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { display: grid; grid-template-columns: repeat(2, 90mm); gap: 6mm; justify-content: center; padding: 6mm 0; }
.card { width: 90mm; height: 120mm; background: #f1e6cc; color: #2b1a10; break-inside: avoid; padding: 4mm; box-sizing: border-box; }
.inner { height: 100%; border: 1.2pt solid #8a6a2c; outline: .6pt solid #8a6a2c; outline-offset: -2.2mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.kicker { font-family: 'IM Fell English SC', serif; letter-spacing: .3em; font-size: 9pt; color: #6e1218; margin: 0; }
h2 { font-family: 'Pinyon Script', cursive; font-weight: 400; font-size: 30pt; margin: 2mm 0 5mm; line-height: 1.1; }
.qr { width: 42mm; height: 42mm; }
.qr svg { width: 100%; height: 100%; }
.short { font-family: 'Cormorant Garamond', serif; font-style: italic; font-size: 8.5pt; margin: 2mm 0 0; color: #8a6a2c; letter-spacing: .04em; }
.hint { font-family: 'Cormorant Garamond', serif; font-style: italic; font-size: 10.5pt; margin: 5mm 0 0; color: #5a3f2a; }
</style></head>
<body><div class="sheet">${cards.join('')}
</div></body></html>`;

writeFileSync(join(root, 'tischkarten.html'), html);
console.log(`${names.length} Tischkarten → tischkarten.html`);
