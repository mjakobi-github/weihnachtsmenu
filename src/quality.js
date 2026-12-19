// Qualitätsstufen und automatische Anpassung an die Leistung des Geräts.
// Reine Logik ohne three.js, damit sie sich mit node --test prüfen lässt.

export const TIER_ORDER = ['low', 'mid', 'high'];

export const TIERS = {
  // maxPixelRatio: Obergrenze der Renderauflösung, maxPixels: Obergrenze der gerenderten Bildpunkte
  // (große Tablets), msaa: Kantenglättung, bloomScale: Rechengröße des Leuchtens relativ zur CSS-Größe,
  // fireShadow: Feuer wirft Schatten, shadowFlicker: Feuerschatten bewegt sich, extraLights: Glutlicht,
  // Lampe, Türschein, Flurlicht und Kerzenschein an Anrichte und Pianino als echte Lichter (sonst als
  // vorberechnetes Licht ohne Glanz, src/bakedLights.js), haze: Hitzeflimmern über dem Feuer,
  // cheapMaterials: matte Flächen als Lambert, kein Samtschimmer und Klarlack (src/cheapMaterials.js)
  high: { maxPixelRatio: 2, maxPixels: Infinity, msaa: 4, bloomScale: 2, fireShadow: true, shadowFlicker: true, extraLights: true, haze: true, cheapMaterials: false },
  mid: { maxPixelRatio: 1.5, maxPixels: Infinity, msaa: 4, bloomScale: 2, fireShadow: true, shadowFlicker: false, extraLights: false, haze: true, cheapMaterials: false },
  low: { maxPixelRatio: 1, maxPixels: 400_000, msaa: 0, bloomScale: 1, fireShadow: false, shadowFlicker: false, extraLights: false, haze: false, cheapMaterials: true },
};

// Abweichungen auf Handys und Tablets. Gemessen auf einem Tablet mit Adreno 615 und einem Handy mit
// Adreno 735: 4× MSAA kostet dort rund ein Drittel bis zwei Drittel der Bildzeit, 2× etwa ein Drittel
// davon; Samtschimmer und Klarlack mit allen Lichtern verdoppeln sie auf dem Tablet. Die hohe Stufe
// glättet Kanten deshalb nur zweifach (Besteck und Tellerrand bleiben ruhig), die mittlere gar nicht
// und rechnet matte Flächen wie die niedrige als Lambert.
export const MOBILE_TIERS = {
  high: { msaa: 2 },
  mid: { msaa: 0, cheapMaterials: true },
  low: {},
};

// Sparmodus für Rechner mit schwacher Grafik, die die mittlere Stufe nicht flüssig schaffen: dieselben
// Abweichungen wie auf Handys und Tablets, dazu in der mittleren Stufe höchstens ~700 000 Bildpunkte,
// und ein gleichmäßiger halber Takt ist erlaubt (QualityGovernor, Option lean). Gemessen mit Intel HD
// Graphics 620 in einem Fenster von 1580 × 790: mittlere Stufe 59 ms je Bild, im Sparmodus 24 ms; die
// niedrige Stufe ist mit 17 ms kaum schneller, aber deutlich unschärfer und ohne Feuerschatten.
export const LEAN_TIERS = {
  high: MOBILE_TIERS.high,
  mid: { ...MOBILE_TIERS.mid, maxPixels: 700_000 },
  low: MOBILE_TIERS.low,
};

// Einstellungen einer Stufe für dieses Gerät
export function tierSettings(name, { mobile = false, lean = false } = {}) {
  if (lean) return { ...TIERS[name], ...LEAN_TIERS[name] };
  return mobile ? { ...TIERS[name], ...MOBILE_TIERS[name] } : TIERS[name];
}

// Auf Handys und Tablets höchstens 1,5-fache Auflösung: bei 2× und mehr ist der Unterschied
// auf dem kleinen Bildschirm kaum zu sehen, das Gerät wird aber deutlich wärmer.
export const MOBILE_MAX_PIXEL_RATIO = 1.5;

const WEAK_GPU = /mali-[4t]|mali-g(31|51|52|57)\b|adreno\D*[3-5]\d\d\b|adreno\D*6[01]\d\b|powervr|swiftshader|llvmpipe|software/i;

// Renderauflösung für eine Stufe: Gerätewert, gedeckelt durch Stufe, Handy-Grenze und Bildpunktzahl.
// settings: die Einstellungen der Stufe für dieses Gerät (tierSettings), sonst die allgemeinen
export function pixelRatioFor(tier, { dpr = 1, width = 1, height = 1, mobile = false, settings } = {}) {
  const q = settings || TIERS[tier];
  let pr = Math.min(dpr, q.maxPixelRatio, mobile ? MOBILE_MAX_PIXEL_RATIO : Infinity);
  const px = width * height * pr * pr;
  if (px > q.maxPixels) pr *= Math.sqrt(q.maxPixels / px);
  return Math.floor(pr * 100 + 1e-6) / 100;
}

// Größe, die dem Leuchten (UnrealBloomPass, rechnet intern halb so groß) übergeben wird.
// Unabhängig von der Auflösung immer im selben Verhältnis zur CSS-Größe (scale = 2 wie bei
// Auflösung 2×): in kleinerer Auflösung springt der Schein kleiner, heller Lichter bei Bewegung
// sichtbar von Raster zu Raster (Flackern). Nur die niedrige Stufe nimmt das für die Leistung hin.
export function bloomSize(bufferWidth, bufferHeight, pixelRatio, scale = 2) {
  const k = scale / pixelRatio;
  return [Math.max(2, Math.round(bufferWidth * k)), Math.max(2, Math.round(bufferHeight * k))];
}

// Startstufe aus dem, was der Browser über das Gerät verrät
export function guessTier({ mobile = false, memory, cores, gpu = '' } = {}) {
  if (WEAK_GPU.test(gpu)) return 'low';
  if (mobile && ((memory && memory <= 3) || (cores && cores <= 4))) return 'low';
  // Handys starten in der Mitte und steigen auf, wenn genug Reserve da ist
  return mobile ? 'mid' : 'high';
}

// Erzwungene Stufe aus dem Link, z. B. ?q=low
export function forcedTier(search = '') {
  const q = new URLSearchParams(search).get('q');
  return TIER_ORDER.includes(q) ? q : null;
}

// Misst Bildzeiten in Fenstern von ~2 s und entscheidet über Ab- oder Aufstieg.
// Abstieg sofort bei unter ~40 fps, Aufstieg erst nach drei flüssigen Fenstern.
// Eine Stufe, die nach einem Aufstieg wieder verlassen werden musste, wird gesperrt (kein Pendeln).
//
// Mit halfRate (Handys und Tablets) gilt ein gleichmäßiger halber Takt als ausreichend: Schafft das
// Gerät die volle Rate nicht sicher (unter ~50 fps), aber jedes Bild deutlich unter 1/30 s (über ~36
// fps), rendert es nur jedes zweite Bild (`halved`, ~30 fps) und behält die Stufe. Knapp darüber
// rastet ein Bild oft erst nach drei Bildwechseln ein, ungebremst ist es dann flüssiger.
// Abgestiegen wird erst, wenn auch der halbe Takt nicht mehr hält; in der untersten Stufe wird dann
// wieder ungebremst gerendert.
// Gedrosselt lässt sich keine Reserve messen; deshalb wird alle ~30 s ein Fenster lang ungebremst
// probiert, ob die volle Rate wieder geht. Aufgestiegen wird nur aus der vollen Rate.
//
// Mit lean (Rechner) wird beim ersten Abstieg aus der mittleren Stufe stattdessen der Sparmodus
// eingeschaltet (`lean`, LEAN_TIERS): die Stufe bleibt, ab dann gilt der halbe Takt wie mit halfRate.
// sample() liefert dabei die unveränderte Stufe, damit ihre Einstellungen neu übernommen werden.
export class QualityGovernor {
  constructor(tier, {
    window = 2, slow = 1 / 40, fast = 1 / 56, upAfter = 3,
    halfRate = false, halveBelow = 1 / 50, halveAbove = 1 / 36, halfSlow = 1 / 27, probeEvery = 30,
    lean = false,
  } = {}) {
    this.tier = tier;
    this.opts = { window, slow, fast, upAfter, halfRate, halveBelow, halveAbove, halfSlow, probeEvery, canLean: lean };
    this.fullRate = { slow, fast, halveBelow };
    this.lean = false;
    this.ceiling = TIER_ORDER.length - 1;
    this.enteredByUp = false;
    this.goodWindows = 0;
    this.halved = false;
    this.probing = false;
    this.sinceProbe = 0;
    this.hold(1.5);
  }

  // Abstand der Bilder bei voller Rate in Sekunden (FramePacer.interval). Gibt der Bildtakt weniger als
  // 60 Bilder/s vor (144 Hz auf Handys: 48), gelten die Schwellen für die volle Rate entsprechend
  // gestreckt: ein Gerät, das den Takt hält, ist nicht zu langsam.
  setFrameBudget(seconds) {
    const k = Math.max(1, seconds * 60);
    const f = this.fullRate, o = this.opts;
    o.slow = f.slow * k; o.fast = f.fast * k; o.halveBelow = f.halveBelow * k;
  }

  // Messung für eine Weile aussetzen (Laden, Shader-Übersetzung, Tab war im Hintergrund)
  hold(seconds) {
    this.holdLeft = seconds;
    this.sum = 0;
    this.frames = 0;
    this.elapsed = 0;
  }

  // Eine Bildzeit in Sekunden einspeisen; liefert die neue Stufe oder null.
  // Ob gerade nur jedes zweite Bild gerendert werden soll, steht danach in `halved`.
  // capped: das Bild war von außen auf ~30 fps gebremst (Ruhe am Platz). Daraus folgt nie ein
  // Stufenwechsel, nur fitsHalfRate wird falsch, wenn auch der halbe Takt nicht hält.
  sample(dt, capped = false) {
    if (!(dt > 0)) return null;
    if (this.holdLeft > 0) { this.holdLeft -= dt; return null; }
    // einzelne Riesenaussetzer (z. B. Garbage Collection) nicht überbewerten
    const d = Math.min(dt, 0.1);
    this.sum += d;
    this.frames++;
    this.elapsed += d;
    if (this.elapsed < this.opts.window) return null;
    const avg = this.sum / this.frames;
    const span = this.elapsed;
    this.sum = 0; this.frames = 0; this.elapsed = 0;
    if (capped && !this.halved) {
      if (avg > this.opts.halfSlow) this.fullAvg = avg;
      return null;
    }
    return this.halved ? this.judgeHalved(avg, span) : this.judgeFull(avg);
  }

  // Passt ein Bild sicher in den halben Takt? Gilt auch für andere Drosselungen auf 30 fps
  // (Ruhe am Platz); bevor gemessen wurde, wird es angenommen.
  get fitsHalfRate() {
    return !(this.fullAvg > this.opts.halveAbove);
  }

  judgeFull(avg) {
    const o = this.opts;
    this.fullAvg = avg;
    const i = TIER_ORDER.indexOf(this.tier);
    if (this.probing) {
      // Probe mit voller Rate: reicht es nicht, zurück zum halben Takt, ohne die Stufe zu ändern
      this.probing = false;
      if (avg > o.halveBelow && avg <= o.halveAbove) return this.halve();
    }
    if (o.halfRate && avg > o.halveBelow && avg <= o.halveAbove) return this.halve();
    if (avg > (o.halfRate ? o.halfSlow : o.slow) && i > 0) {
      if (o.canLean && !this.lean && this.tier === 'mid') return this.goLean();
      if (this.enteredByUp) this.ceiling = i - 1;
      return this.change(TIER_ORDER[i - 1], false);
    }
    if (avg < o.fast && i < this.ceiling) {
      if (++this.goodWindows >= o.upAfter) return this.change(TIER_ORDER[i + 1], true);
    } else {
      this.goodWindows = 0;
    }
    return null;
  }

  judgeHalved(avg, span) {
    const o = this.opts;
    const i = TIER_ORDER.indexOf(this.tier);
    if (avg > o.halfSlow) {
      if (i > 0) {
        if (this.enteredByUp) this.ceiling = i - 1;
        return this.change(TIER_ORDER[i - 1], false);
      }
      // unterste Stufe: der halbe Takt kostet hier nur Bilder
      this.halved = false;
      this.hold(1);
      return null;
    }
    this.sinceProbe += span;
    if (this.sinceProbe >= o.probeEvery) {
      this.halved = false;
      this.probing = true;
      this.hold(0.5);
    }
    return null;
  }

  goLean() {
    this.lean = true;
    this.opts.halfRate = true;
    return this.change(this.tier, false);
  }

  halve() {
    this.halved = true;
    this.sinceProbe = 0;
    this.goodWindows = 0;
    this.hold(1);
    return null;
  }

  change(tier, up) {
    this.tier = tier;
    this.enteredByUp = up;
    this.goodWindows = 0;
    // in der neuen Stufe zuerst wieder die volle Rate probieren
    this.halved = false;
    this.probing = false;
    this.hold(1);
    return tier;
  }
}

// Bildtakt: begrenzt auf etwa maxFps, indem bei schnellen Displays nur jeder n-te
// Rückruf gerendert wird (ganzzahlig, damit der Abstand gleichmäßig bleibt: 120 Hz → 60,
// 144 Hz → 72, 90 Hz bleibt 90). Mit roundUp (Handys und Tablets) wird nie mehr als maxFps
// gerendert, das hält das Gerät kühler: 144 Hz → 48, 90 Hz → 45, 120 Hz → 60.
// Mit minInterval lässt sich zusätzlich drosseln (Menü).
export class FramePacer {
  constructor({ maxFps = 60, sampleSize = 60, roundUp = false } = {}) {
    this.maxFps = maxFps;
    this.roundUp = roundUp;
    this.sampleSize = sampleSize;
    this.deltas = [];
    this.refreshMs = 0;
    this.divisor = 1;
    this.lastTs = null;
    this.lastRender = -Infinity;
  }

  // Für jeden Bildrückruf aufrufen; true heißt: dieses Bild rendern.
  // Nach der Zeit seit dem letzten gerenderten Bild, nicht nach der Zahl der Rückrufe: dauert ein Bild
  // länger als ein Bildwechsel, kommt der nächste Rückruf später und wird dann gleich gerendert.
  tick(ts, minInterval = 0) {
    if (this.lastTs !== null) this.measure(ts - this.lastTs);
    this.lastTs = ts;
    const wait = Math.max(minInterval, this.refreshMs ? this.interval : 0);
    if (ts - this.lastRender < wait - this.refreshMs / 2) return false;
    this.lastRender = ts;
    return true;
  }

  // Bildwiederholrate aus den kürzesten Abständen schätzen (gerenderte Bilder dauern länger)
  measure(delta) {
    if (!(delta > 0) || delta > 100) return; // Hintergrund-Tab o. Ä.
    this.deltas.push(delta);
    if (this.deltas.length < this.sampleSize) return;
    const sorted = this.deltas.sort((a, b) => a - b);
    this.refreshMs = sorted[Math.floor(sorted.length * 0.2)];
    this.deltas = [];
    const hz = 1000 / this.refreshMs;
    const r = hz / this.maxFps;
    this.divisor = Math.max(1, this.roundUp ? Math.ceil(r - 0.05) : Math.floor(r + 0.05));
  }

  // Abstand der gerenderten Bilder in ms ohne zusätzliche Drosselung (vor der ersten Messung 1/maxFps)
  get interval() {
    return this.refreshMs ? this.divisor * this.refreshMs : 1000 / this.maxFps;
  }
}
