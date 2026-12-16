// Klaviatur ohne three.js: welche Taste schwarz ist, wo sie liegt und welche Computertaste welchen Ton spielt.
// Töne als MIDI-Nummern (60 = c', 69 = a' = 440 Hz).

export const LOWEST = 21; // A0, tiefste Taste
export const HIGHEST = 108; // C8, höchste Taste

const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = (midi) => BLACK.has(((midi % 12) + 12) % 12);

// Lage jeder Taste in Weißtastenbreiten: weiße Tasten liegen auf ganzen Plätzen (Mitte bei i + 0.5),
// schwarze auf der Fuge zwischen ihren weißen Nachbarn.
export function keyLayout(lo = LOWEST, hi = HIGHEST) {
  const keys = [];
  let white = 0;
  for (let m = lo; m <= hi; m++) {
    if (isBlack(m)) keys.push({ midi: m, black: true, x: white });
    else { keys.push({ midi: m, black: false, x: white + 0.5 }); white++; }
  }
  return { keys, whites: white };
}

// Computertastatur nach Lage der Tasten (KeyboardEvent.code), wie bei einer kleinen Klaviatur:
// untere Buchstabenreihe weiße Tasten, darüber die schwarzen.
export const KEY_CODES = [
  ['KeyA', 0], ['KeyW', 1], ['KeyS', 2], ['KeyE', 3], ['KeyD', 4], ['KeyF', 5], ['KeyT', 6], ['KeyG', 7],
  ['KeyY', 8], ['KeyH', 9], ['KeyU', 10], ['KeyJ', 11], ['KeyK', 12], ['KeyO', 13], ['KeyL', 14], ['KeyP', 15],
  ['Semicolon', 16], ['Quote', 17],
];
const CODE_OFFSET = new Map(KEY_CODES);

// Beschriftung auf einer deutschen Tastatur (falls der Browser das Layout nicht verrät)
export const GERMAN_LABELS = { KeyY: 'Z', Semicolon: 'Ö', Quote: 'Ä' };

export function noteForCode(code, base) {
  const off = CODE_OFFSET.get(code);
  return off === undefined ? null : base + off;
}

// Grundton der eingeblendeten Klaviatur (immer ein C) in Oktavschritten verschieben, innerhalb des Tonumfangs
export const BASE_MIN = 36, BASE_MAX = 84;
export function shiftBase(base, octaves) {
  return Math.min(BASE_MAX, Math.max(BASE_MIN, base + 12 * octaves));
}

export const noteName = (midi) => ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'Ais', 'H'][midi % 12] + (Math.floor(midi / 12) - 1);
