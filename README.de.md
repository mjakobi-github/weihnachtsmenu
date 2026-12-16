# Weihnachtsmenü – der Brief am Kamin

*[English version](README.md)*

Eine interaktive 3D-Szene für das Telefon: Der Gast steht vor einer Tür, tritt ein, geht durch einen
viktorianischen Salon mit Kaminfeuer und geschmücktem Baum zum Tisch, bricht das Siegel eines Briefes
und liest das Menü. Raum, Texturen und Klänge werden komplett im Browser erzeugt – es gibt keine Bild-
oder Audiodateien.

Am Tisch kann man über **Aufstehen** frei durch den Raum gehen: auf den Boden tippen, um hinzugehen
(Telefon), oder WASD bzw. die Pfeiltasten (Computer); Wischen oder Ziehen zum Umsehen. Ein Tipp auf den
Brief oder **Zurück zum Platz** führt wieder an den Platz.

**Ausprobieren:** https://mjakobi-github.github.io/weihnachtsmenu/
**Eigenes Menü erstellen:** https://mjakobi-github.github.io/weihnachtsmenu/editor.html

## Drei Wege zum eigenen Menü

### 1. Ohne alles: Menü im Link

Im [Editor](https://mjakobi-github.github.io/weihnachtsmenu/editor.html) die Gänge eintragen. Er erzeugt
einen Link und einen QR-Code, in denen das ganze Menü steckt (komprimiert, hinter dem `#`, wird an keinen
Server geschickt). Den Link per Messenger verschicken oder den QR-Code drucken.

- Als Link ideal. Als QR-Code wird er dichter, je länger das Menü ist – der Editor sagt, wie groß man ihn
  mindestens drucken sollte (typisch 6 cm).
- Ist ein Link abgeschnitten, zeigt die Seite einen Hinweis statt eines falschen Menüs.
- Wurde ein Link-Menü einmal geöffnet, merkt sich das Telefon es 48 Stunden lang – auch wenn beim
  Neuladen der Teil nach dem `#` verloren geht.

### 2. Eigene Kopie auf GitHub Pages

1. Dieses Repository forken.
2. `public/menu.json` bearbeiten (oder im Editor ausfüllen und auf **menu.json** tippen) und
   `"beispiel": false` setzen.
3. Unter *Settings → Pages → Source* „GitHub Actions“ wählen. Jeder Push veröffentlicht die Seite neu.

### 3. Eigener Server im Heimnetz

Siehe [Hosten](#hosten). `menu.json` liegt im gebauten Ordner und kann jederzeit **ohne neu zu bauen**
geändert werden.

## Das Menü (`public/menu.json`)

```json
{
  "beispiel": false,
  "kicker": "Anno Domini MMXXVI",
  "title": "Weihnachtsmenü",
  "date": "zum Heiligen Abend",
  "courses": [
    { "label": "Vorspeise", "dish": "Geräucherte Forelle", "desc": "auf Rote-Bete-Carpaccio",
      "wine": "Riesling Kabinett", "tag": "vegetarisch", "alt": "oder: …" }
  ],
  "footer": "Frohe Weihnachten",
  "footnote": "Bitte sprecht uns bei Unverträglichkeiten an.",
  "monogramm": "MJ",
  "gast": ""
}
```

Leere oder fehlende Felder werden nicht angezeigt. `monogramm` (1–2 Buchstaben) erscheint im Wachssiegel,
sonst ein Stern. `"beispiel": true` blendet den Vermerk „Beispielmenü“ ein.

**Welches Menü gewinnt?** Link (`#m=…`) → `menu.json` (wenn kein Beispiel) → zuletzt geöffnetes
Link-Menü (max. 48 h) → Beispiel.

Der Name des Gastes kommt aus der Adresse: `…/?gast=Anna`. Er erscheint an der Tür, auf dem Umschlag und
auf der Menükarte.

## Tischkarten mit QR-Code

```bash
# Namen in scripts/gaeste.txt eintragen (einer pro Zeile)
npm run tischkarten -- http://192.168.1.10:8080/
npm run tischkarten -- http://192.168.1.10:8080/ --nfc --kurz menue.fritz.box
```

Erzeugt `tischkarten.html` (A4, 2 Karten pro Reihe, 90 × 120 mm) mit persönlichem QR-Code pro Gast.

- `--nfc` ergänzt „oder das Telefon hier auflegen“. Dazu einen NFC-Sticker (z. B. NTAG215/216, mit einer
  App wie *NFC Tools* beschrieben) unter die Karte kleben – iPhones ab XS und fast alle Android-Telefone
  öffnen den Link dann ohne App.
- `--kurz` druckt eine kurze Adresse zum Abtippen klein darunter.

## Entwickeln

```bash
npm install
npm run dev     # http://localhost:5173, auch im WLAN erreichbar
npm test        # Tests für Menü-Kodierung und -Auswahl
npm run build   # erzeugt dist/ (rein statische Dateien)
```

## Hosten

`dist/` ist eine rein statische Seite mit relativen Pfaden – sie läuft auf jedem Webserver und auch in einem
Unterordner. HTTPS ist nicht nötig.

```bash
npm run build
rsync -av --delete dist/ user@server:/var/www/weihnachten/
```

**nginx**

```nginx
server {
    listen 8080;
    root /var/www/weihnachten;
    index index.html;
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
    location /assets/ { expires 30d; add_header Cache-Control "public, immutable"; }
}
```

**Caddy**

```
:8080 {
    root * /var/www/weihnachten
    file_server
    encode gzip
}
```

Schnell ohne Webserver: `npx vite preview --host --port 8080`.
Im Heimnetz am besten eine feste IP-Adresse für den Server einstellen, damit die QR-Codes gültig bleiben.

## Technik

- **three.js** mit Bloom, Hitzeflimmern, Vignette und Filmkorn; ACES-Tonemapping, Schatten vom Kaminfeuer,
  gebackene Kontaktschatten, Raumspiegelungen
- **Shader**: Feuer und Rauch (fBm-Rauschen), Funken, Kerzenflammen, Lichterketten, Schnee
- **Prozedurale Texturen** auf Canvas: Tapete, Dielen, Marmor, Ziegel, Teppich, Gemälde, Papier, Siegel
- **Prozeduraler Raumklang** (Web Audio, HRTF): Kaminfeuer aus der richtigen Richtung, Tür, Schritte,
  Papier, Siegelbruch, Spieluhr mit „Stille Nacht“
- Drei Qualitätsstufen (hoch/mittel/niedrig), aus dem Gerät geschätzt und während des Laufens in beide Richtungen
  angepasst; erzwingen mit `?q=low`, `?q=mid` oder `?q=high`; `?fps` zeigt Bildrate, Stufe und Renderauflösung. Ohne WebGL erscheint direkt die Menükarte

## Lizenz

Code: [MIT](LICENSE). Schriften über Fontsource unter der SIL Open Font License
(Cormorant Garamond, IM Fell English, Pinyon Script). three.js: MIT.
