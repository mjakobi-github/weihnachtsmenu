// Alle Klänge werden im Browser erzeugt (Web Audio API) – keine Audiodateien.
// Kaminfeuer, Türknarren, Schritte, Papier, Siegelbruch, eine Spieluhr („Stille Nacht“) und das Pianino.
// Raumklang: Feuer und Tür sitzen per HRTF-Panner an ihrem Ort im Raum, der Zuhörer folgt der Kamera,
// ein kurzer Raumhall gibt dem Zimmer Größe.

// Orte im Raum (Weltkoordinaten, passend zu room.js)
const FIRE_POS = [0, 0.5, -4.6];
const DOOR_POS = [0, 1.3, 5];
const PIANO_POS = [2.2, 0.9, 4.7];

export class SoundScape {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicOn = false;
  }

  // Muss direkt in einem Tipp-/Klick-Handler aufgerufen werden (iOS!)
  unlock() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    // iOS: stummer Puffer zum „Aufwecken“
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.master.gain.setTargetAtTime(this.enabled ? 1 : 0, ctx.currentTime, 0.5);

    // Raumhall: kurzer, dunkler Nachhall eines möblierten Zimmers
    this.roomIn = ctx.createGain();
    const roomVerb = ctx.createConvolver();
    roomVerb.buffer = this.makeImpulse(1.3, 2.2);
    const roomTone = ctx.createBiquadFilter();
    roomTone.type = 'lowpass'; roomTone.frequency.value = 3200;
    const roomOut = ctx.createGain(); roomOut.gain.value = 0.5;
    this.roomIn.connect(roomVerb).connect(roomTone).connect(roomOut).connect(this.master);

    this.noise = this.makeNoise(4, 'white');
    this.brown = this.makeNoise(6, 'brown');
    this.startFire();
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    // weicher Hall für die Spieluhr
    const verb = ctx.createConvolver();
    verb.buffer = this.makeImpulse(2.4);
    const verbGain = ctx.createGain(); verbGain.gain.value = 0.35;
    this.musicBus.connect(this.master);
    this.musicBus.connect(verb).connect(verbGain).connect(this.master);

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.25);
  }

  makeNoise(seconds, type) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  makeImpulse(seconds, decay = 3) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  // Punktquelle im Raum (HRTF), Pegel fällt mit der Entfernung
  makePanner([x, y, z], refDistance = 2.5) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.rolloffFactor = 1;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
    return p;
  }

  // Zuhörer = Kamera (Position und Blickrichtung)
  setListener(camera) {
    if (!this.ctx) return;
    const L = this.ctx.listener;
    const e = camera.matrixWorld.elements;
    const pos = [e[12], e[13], e[14]];
    const fwd = [-e[8], -e[9], -e[10]];
    const up = [e[4], e[5], e[6]];
    if (L.positionX) {
      const t = this.ctx.currentTime;
      const set = (param, v) => param.setTargetAtTime(v, t, 0.03);
      set(L.positionX, pos[0]); set(L.positionY, pos[1]); set(L.positionZ, pos[2]);
      set(L.forwardX, fwd[0]); set(L.forwardY, fwd[1]); set(L.forwardZ, fwd[2]);
      set(L.upX, up[0]); set(L.upY, up[1]); set(L.upZ, up[2]);
    } else {
      L.setPosition(...pos);
      L.setOrientation(...fwd, ...up);
    }
  }

  // ------------------------------------------------------------------ Kaminfeuer
  startFire() {
    const ctx = this.ctx;
    this.fireBus = ctx.createGain();
    this.fireBus.gain.value = 0.35;
    // dumpf durch die Tür, offen im Raum
    this.fireMuffle = ctx.createBiquadFilter();
    this.fireMuffle.type = 'lowpass';
    this.fireMuffle.frequency.value = 600;
    this.firePanner = this.makePanner(FIRE_POS, 2.5);
    const fireSend = ctx.createGain(); fireSend.gain.value = 0.35;
    this.fireBus.connect(this.fireMuffle).connect(this.firePanner).connect(this.master);
    this.firePanner.connect(fireSend).connect(this.roomIn);

    // Grundrauschen (Brausen der Flammen)
    const roar = ctx.createBufferSource();
    roar.buffer = this.brown; roar.loop = true;
    const roarF = ctx.createBiquadFilter();
    roarF.type = 'lowpass'; roarF.frequency.value = 320;
    const roarG = ctx.createGain(); roarG.gain.value = 0.55;
    roar.connect(roarF).connect(roarG).connect(this.fireBus);
    roar.start();
    // langsames Atmen des Feuers
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.18;
    lfo.connect(lfoG).connect(roarG.gain); lfo.start();

    // Zischen
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noise; hiss.loop = true;
    const hissF = ctx.createBiquadFilter();
    hissF.type = 'bandpass'; hissF.frequency.value = 2400; hissF.Q.value = 0.6;
    const hissG = ctx.createGain(); hissG.gain.value = 0.018;
    hiss.connect(hissF).connect(hissG).connect(this.fireBus);
    hiss.start();

    // Knistern
    const crackle = () => {
      if (!this.ctx) return;
      const now = ctx.currentTime;
      const burst = Math.random() < 0.12 ? 2 + Math.floor(Math.random() * 4) : 1;
      for (let i = 0; i < burst; i++) {
        const t = now + 0.01 + i * (0.015 + Math.random() * 0.04);
        const pop = Math.random() < 0.07;
        this.click(t, {
          freq: pop ? 700 + Math.random() * 600 : 1800 + Math.random() * 4200,
          q: pop ? 2 : 1 + Math.random() * 3,
          gain: pop ? 0.5 + Math.random() * 0.4 : 0.06 + Math.random() * 0.22,
          dur: pop ? 0.05 : 0.008 + Math.random() * 0.025,
          dest: this.fireBus,
        });
      }
      const next = Math.random() < 0.3 ? 20 + Math.random() * 60 : 80 + Math.random() * 380;
      setTimeout(crackle, next);
    };
    crackle();
  }

  // Ausgang für Tür-Geräusche: an der Tür im Raum, mit Hall
  doorOut() {
    if (!this.doorPanner) {
      this.doorPanner = this.makePanner(DOOR_POS, 1.5);
      const send = this.ctx.createGain(); send.gain.value = 0.3;
      this.doorPanner.connect(this.master);
      this.doorPanner.connect(send).connect(this.roomIn);
    }
    return this.doorPanner;
  }

  click(t, { freq, q, gain, dur, dest }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest || this.master);
    src.start(t, Math.random() * 3, dur + 0.02);
  }

  // Ob die Tür offen ist (die Entfernung regelt der Panner)
  setFireMix(distance, doorOpen) {
    if (!this.ctx) return;
    const vol = 0.55 * (0.35 + 0.65 * doorOpen);
    this.fireBus.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.15);
    this.fireMuffle.frequency.setTargetAtTime(500 + doorOpen * 11000, this.ctx.currentTime, 0.15);
  }

  // ------------------------------------------------------------------ Schlittenglöckchen
  // Leises Schellengeläut von draußen, gedämpft durch das Fenster, im Trab-Rhythmus.
  sleighBells(pos, duration = 30) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + 0.1, end = t0 + duration;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, t0);
    bus.gain.linearRampToValueAtTime(0.2, t0 + duration * 0.35);
    bus.gain.setValueAtTime(0.2, t0 + duration * 0.55);
    bus.gain.linearRampToValueAtTime(0, end);
    const glass = ctx.createBiquadFilter();
    glass.type = 'lowpass'; glass.frequency.value = 3800; glass.Q.value = 0.5;
    bus.connect(glass).connect(this.makePanner([pos.x, pos.y, pos.z], 3)).connect(this.master);
    const bell = (t, f, gain) => {
      const g = ctx.createGain();
      const len = 0.12 + Math.random() * 0.14;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      g.connect(bus);
      for (const [ratio, amp] of [[1, 1], [2.76, 0.35]]) {
        const o = ctx.createOscillator();
        o.frequency.value = f * ratio;
        const og = ctx.createGain(); og.gain.value = amp;
        o.connect(og).connect(g);
        o.start(t); o.stop(t + len + 0.02);
      }
    };
    // Geläut in Häppchen vorausplanen statt alles auf einmal
    let next = t0;
    const plan = () => {
      const until = Math.min(end, ctx.currentTime + 1.2);
      for (; next < until; next += 0.36 + (Math.random() - 0.5) * 0.06) {
        const n = 3 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) {
          const f = [2950, 3420, 3980, 4650][Math.floor(Math.random() * 4)] * (0.98 + Math.random() * 0.04);
          bell(next + Math.random() * 0.05, f, 0.04 + Math.random() * 0.05);
        }
      }
      if (next < end) setTimeout(plan, 500);
    };
    plan();
  }

  // ------------------------------------------------------------------ Tür
  doorLatch() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this.doorOut();
    this.click(t, { freq: 2600, q: 4, gain: 0.5, dur: 0.03, dest: out });
    this.click(t + 0.06, { freq: 1500, q: 3, gain: 0.35, dur: 0.04, dest: out });
    this.thump(t + 0.02, 90, 0.25, out);
  }

  doorCreak(duration = 2.2) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    // Haft-Gleit-Reibung: Impulsfolge mit wandernder Rate durch Resonanzen
    let phase = 0;
    const res = [[520, 0.004], [1130, 0.0025], [1900, 0.0015]];
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const k = t / duration;
      const env = Math.sin(Math.PI * Math.min(1, k * 1.15)) * (0.6 + 0.4 * Math.sin(t * 7.0));
      const rate = 38 + 70 * Math.sin(k * Math.PI * 1.3) + 20 * Math.sin(t * 23);
      phase += rate / sr;
      if (phase >= 1) {
        phase -= 1;
        const amp = env * (0.6 + Math.random() * 0.4);
        for (const [f, decay] of res) {
          const n = Math.min(len - i, Math.floor(decay * sr * 4));
          for (let j = 0; j < n; j++) d[i + j] += amp * Math.sin((2 * Math.PI * f * j) / sr) * Math.exp(-j / (decay * sr)) * 0.3;
        }
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = 0.22;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 250;
    src.connect(hp).connect(g).connect(this.doorOut());
    src.start(ctx.currentTime + 0.1);
  }

  thump(t, freq, gain, dest) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(dest || this.master);
    o.start(t); o.stop(t + 0.2);
  }

  footstep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!this.stepOut) {
      // Dielen: direkt + etwas Raumhall
      this.stepOut = this.ctx.createGain();
      const send = this.ctx.createGain(); send.gain.value = 0.45;
      this.stepOut.connect(this.master);
      this.stepOut.connect(send).connect(this.roomIn);
    }
    const out = this.stepOut;
    this.thump(t, 85 + Math.random() * 15, 0.32, out);
    this.click(t + 0.004, { freq: 400 + Math.random() * 200, q: 1, gain: 0.12, dur: 0.07, dest: out });
    this.click(t + 0.01, { freq: 2600, q: 2, gain: 0.03, dur: 0.03, dest: out });
  }

  // ------------------------------------------------------------------ Papier
  rustle(duration = 0.7, gain = 0.16, freq = 3200) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    // unregelmäßige Hüllkurve wie knitterndes Papier
    const steps = Math.floor(duration * 40);
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const env = Math.sin(Math.PI * k);
      g.gain.linearRampToValueAtTime(gain * env * (0.3 + Math.random() * 0.9), t + k * duration);
    }
    g.gain.linearRampToValueAtTime(0, t + duration + 0.02);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2, duration + 0.1);
  }

  slide(duration = 1.1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(1800, t);
    f.frequency.linearRampToValueAtTime(4200, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.15);
    g.gain.linearRampToValueAtTime(0.05, t + duration * 0.8);
    g.gain.linearRampToValueAtTime(0, t + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2, duration + 0.1);
  }

  sealCrack() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.click(t, { freq: 3400, q: 3, gain: 0.7, dur: 0.02 });
    this.click(t + 0.012, { freq: 1700, q: 2, gain: 0.5, dur: 0.04 });
    for (let i = 0; i < 6; i++) this.click(t + 0.03 + i * 0.02 + Math.random() * 0.02, { freq: 4000 + Math.random() * 3000, q: 2, gain: 0.12, dur: 0.012 });
  }

  // ------------------------------------------------------------------ Spieluhr
  setMusic(on) {
    this.musicOn = on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(on && !this.musicHushed ? 0.5 : 0, t, on ? 0.3 : 0.6);
    if (on && !this.musicTimer) this.scheduleMusic();
  }

  // Spieluhr schweigt, solange jemand am Pianino sitzt
  hushMusic(on) {
    this.musicHushed = on;
    if (this.ctx && this.musicOn) this.setMusic(true);
  }

  // ------------------------------------------------------------------ Pianino
  // Additive Klaviersaite: leicht gespreizte Obertöne (Saitensteife), zwei minimal verstimmte Chöre im Grundton,
  // Anschlagsgeräusch des Hammers; erst schneller, dann langsamer Ausklang, Höhen klingen schneller ab.
  // Loslassen dämpft die Saite (die obersten Töne haben wie beim echten Klavier keinen Dämpfer).
  pianoOut() {
    if (!this.pianoPanner) {
      this.pianoPanner = this.makePanner(PIANO_POS, 2.2);
      const send = this.ctx.createGain(); send.gain.value = 0.45;
      this.pianoPanner.connect(this.master);
      this.pianoPanner.connect(send).connect(this.roomIn);
      this.pianoVoices = new Map();
    }
    return this.pianoPanner;
  }

  pianoNoteOn(midi, velocity = 0.75) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.pianoOut();
    this.pianoNoteOff(midi, 0.03); // gleiche Taste erneut: alte Saite kurz abdämpfen
    // höchstens 24 klingende Töne: der älteste weicht
    if (this.pianoVoices.size >= 24) this.pianoNoteOff(this.pianoVoices.keys().next().value, 0.05);
    const t = ctx.currentTime + 0.004;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const k = Math.min(1, Math.max(0, (midi - 21) / 87)); // 0 tiefste … 1 höchste Taste
    const decay = 7.5 * Math.pow(0.07, k) + 0.6; // Sekunden bis fast still
    const B = 0.00012 + 0.0009 * k * k; // Saitensteife: Obertöne liegen etwas zu hoch
    const level = 0.16 * Math.pow(velocity, 1.4) * (1.15 - 0.35 * k);

    const damper = ctx.createGain();
    damper.gain.value = 1;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.4;
    const bright = Math.min(16000, f * (3 + 9 * velocity) + 800);
    tone.frequency.setValueAtTime(bright, t);
    tone.frequency.exponentialRampToValueAtTime(Math.max(f * 1.6, 400), t + decay * 0.6);
    tone.connect(damper).connect(out);

    const oscs = [];
    const partials = midi < 50 ? 10 : midi < 75 ? 7 : 4;
    for (let n = 1; n <= partials; n++) {
      const fn = n * f * Math.sqrt(1 + B * n * n);
      if (fn > 15000) break;
      // Hammer trifft bei etwa einem Achtel der Saite: der achte Oberton fehlt fast
      const strike = Math.abs(Math.sin(Math.PI * n / 8.3)) / Math.sin(Math.PI / 8.3);
      const amp = level * Math.pow(n, -1.15) * (0.35 + 0.65 * strike) * (n === 1 ? 1 : 0.8);
      const g = ctx.createGain();
      const life = decay / (1 + 0.45 * (n - 1));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.0025);
      g.gain.setTargetAtTime(amp * 0.4, t + 0.0025, 0.08 + life * 0.04); // schneller Anteil
      g.gain.setTargetAtTime(0, t + 0.25, life * 0.32); // langer Nachklang
      g.connect(tone);
      const chorus = n <= 2 ? [-0.9, 0.9] : [0];
      for (const cents of chorus) {
        const o = ctx.createOscillator();
        o.frequency.value = fn;
        o.detune.value = cents;
        if (chorus.length > 1) {
          const half = ctx.createGain(); half.gain.value = 0.55;
          o.connect(half).connect(g);
        } else o.connect(g);
        o.start(t);
        o.stop(t + decay * 1.3 + 0.1);
        oscs.push(o);
      }
    }
    // Anschlag: kurzes, gefiltertes Klopfen
    this.click(t, { freq: Math.min(4500, Math.max(500, f * 2.2)), q: 1.2, gain: 0.05 * velocity, dur: 0.03, dest: out });
    this.thump(t, Math.min(180, f * 0.5 + 60), 0.035 * velocity, out);

    this.pianoVoices.set(midi, { damper, oscs, undamped: midi >= 89 });
  }

  pianoNoteOff(midi, fade) {
    const v = this.pianoVoices?.get(midi);
    if (!v || !this.ctx) return;
    this.pianoVoices.delete(midi);
    const t = this.ctx.currentTime;
    const tau = fade ?? (v.undamped ? 0.9 : 0.09);
    v.damper.gain.cancelScheduledValues(t);
    v.damper.gain.setTargetAtTime(0, t, tau);
    for (const o of v.oscs) { try { o.stop(t + tau * 7); } catch { /* schon beendet */ } }
  }

  pianoAllOff() {
    for (const m of [...(this.pianoVoices?.keys() || [])]) this.pianoNoteOff(m);
  }

  scheduleMusic() {
    const ctx = this.ctx;
    // Stille Nacht (Franz Xaver Gruber, 1818), 6/8, in C. Dauer in Achteln.
    const N = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77 };
    const melody = [
      ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
      ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
      ['D5', 4], ['D5', 2], ['B4', 6], ['C5', 4], ['C5', 2], ['G4', 6],
      ['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
      ['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2], ['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6],
      ['D5', 4], ['D5', 2], ['F5', 3], ['D5', 1], ['B4', 2], ['C5', 6], ['E5', 6],
      ['C5', 3], ['G4', 1], ['E4', 2], ['G4', 3], ['F4', 1], ['D4', 2], ['C4', 12], [null, 6],
    ];
    // Basstöne je Takt (6 Achtel)
    const bass = ['C', 'C', 'C', 'C', 'G', 'G', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G', 'G', 'C', 'C', 'C', 'G', 'C', 'C', null];
    const bassNote = { C: 48, F: 53, G: 55 };
    const eighth = 0.36;
    let time = ctx.currentTime + 0.3;
    const loop = () => {
      if (!this.musicOn) { this.musicTimer = null; return; }
      let t = time;
      for (const [n, d] of melody) {
        if (n) this.tine(t, N[n] + 12, 0.22);
        t += d * eighth;
      }
      bass.forEach((b, i) => {
        if (b) {
          this.tine(time + i * 6 * eighth, bassNote[b] + 12, 0.1);
          this.tine(time + i * 6 * eighth + 3 * eighth, bassNote[b] + 19, 0.06);
        }
      });
      const total = melody.reduce((a, [, d]) => a + d, 0) * eighth;
      time += total;
      this.musicTimer = setTimeout(loop, (time - ctx.currentTime - 1.0) * 1000);
    };
    loop();
  }

  tine(t, midi, gain) {
    const ctx = this.ctx;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(gain * 0.3, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    g.connect(this.musicBus);
    // Grundton + leicht unharmonische Obertöne einer Stahlzunge
    for (const [ratio, amp] of [[1, 1], [2.0, 0.18], [5.4, 0.06], [3.01, 0.05]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * ratio;
      const og = ctx.createGain();
      og.gain.value = amp;
      if (ratio > 2) {
        og.gain.setValueAtTime(amp, t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      }
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 2.7);
    }
  }
}
