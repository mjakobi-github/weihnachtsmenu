# Christmas Menu – the letter by the fireplace

*[Deutsche Version](README.de.md)*

An interactive 3D scene for phones: the guest stands in front of a door, steps into a Victorian parlour with
a crackling fire and a decorated tree, walks to the table, breaks the wax seal of a letter and reads the
dinner menu. Room, textures and sounds are generated entirely in the browser – there are no image or audio
files.

At the table, **Aufstehen** (stand up) lets the guest walk around the room: tap the floor to walk there
(phone) or use WASD / arrow keys (computer); swipe or drag to look around. Tapping the letter or
**Zurück zum Platz** leads back to the seat.

**Try it:** https://mjakobi-github.github.io/weihnachtsmenu/
**Create your own menu:** https://mjakobi-github.github.io/weihnachtsmenu/editor.html

> The interface is in German. Menu texts are free text, so the menu itself can be in any language.

## Three ways to your own menu

### 1. Nothing to install: menu in the link

Fill in the courses in the [editor](https://mjakobi-github.github.io/weihnachtsmenu/editor.html). It creates a
link and a QR code that contain the whole menu (compressed, after the `#`, never sent to any server).
Share the link via messenger or print the QR code.

- Perfect as a link. As a QR code it gets denser the longer the menu is – the editor tells you the minimum
  print size (typically 6 cm).
- A truncated link shows a notice instead of a wrong menu.
- Once a link menu has been opened, the phone remembers it for 48 hours, even if the part after the `#`
  is lost on reload.

### 2. Your own copy on GitHub Pages

1. Fork this repository.
2. Edit `public/menu.json` (or fill in the editor and tap **menu.json**) and set `"beispiel": false`.
3. Under *Settings → Pages → Source* choose "GitHub Actions". Every push republishes the page.

### 3. Your own server at home

See [Hosting](#hosting). `menu.json` sits in the build folder and can be changed at any time **without
rebuilding**.

## The menu (`public/menu.json`)

| Field | Meaning |
|---|---|
| `beispiel` | `true` shows an "example menu" note |
| `kicker`, `title`, `date` | header lines |
| `courses[]` | `label`, `dish`, `desc`, `alt` (alternative), `wine`, `tag` (e.g. vegetarian) |
| `footer`, `footnote` | closing lines |
| `monogramm` | 1–2 letters in the wax seal (otherwise a star) |
| `gast` | default guest name |

Empty or missing fields are not shown.

**Which menu wins?** link (`#m=…`) → `menu.json` (unless it is an example) → last opened link menu
(max. 48 h) → example.

The guest name comes from the address: `…/?gast=Anna`.

## Place cards with QR codes

```bash
# one name per line in scripts/gaeste.txt
npm run tischkarten -- http://192.168.1.10:8080/ --nfc --kurz menu.example
```

Creates `tischkarten.html` (A4, 90 × 120 mm cards) with a personal QR code per guest. `--nfc` adds a
"or place your phone here" line for an NFC sticker (NTAG215/216) under the card; `--kurz` prints a short
address to type in.

## Development

```bash
npm install
npm run dev     # http://localhost:5173, also reachable in your Wi-Fi
npm test        # tests for menu encoding and selection
npm run build   # creates dist/ (plain static files)
```

## Hosting

`dist/` is a static site with relative paths – it runs on any web server, also in a sub folder. HTTPS is
not required. Example configurations for nginx and Caddy are in the [German README](README.de.md#hosten).

## Technology

- **three.js** with bloom, heat haze, vignette and film grain; ACES tone mapping, fire shadows, baked
  contact shadows, room reflections
- **Shaders**: fire and smoke (fBm noise), sparks, candle flames, fairy lights, snow
- **Procedural canvas textures**: wallpaper, floorboards, marble, bricks, rug, paintings, paper, seal
- **Procedural spatial sound** (Web Audio, HRTF): fire from the right direction, door, footsteps, paper,
  seal breaking, music box playing "Silent Night"
- Three quality levels (high/medium/low), picked from the device and adjusted automatically while running,
  in both directions; force one with `?q=low`, `?q=mid` or `?q=high`; `?fps` shows frame rate, level and render size. Without WebGL the menu card is shown directly

## License

Code: [MIT](LICENSE). Fonts via Fontsource under the SIL Open Font License (Cormorant Garamond,
IM Fell English, Pinyon Script). three.js: MIT.
