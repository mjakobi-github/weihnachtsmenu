import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/im-fell-english/400.css';
import '@fontsource/im-fell-english/400-italic.css';
import '@fontsource/im-fell-english-sc/400.css';
import '@fontsource/pinyon-script/400.css';
import './menuCard.css';
import './style.css';

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { resolveMenu } from './menuSource.js';
import { buildMenuCardHTML } from './menuCard.js';
import EXAMPLE_MENU from '../public/menu.json';
import * as T from './textures.js';
import { buildRoom, TABLE, DOOR, FIREPLACE, ROOM, ARMCHAIR, SIDE_TABLE } from './room.js';
import { setupFireShadows, bakeContactShadow, captureRoomEnvironment, pointShadowTaps } from './lighting.js';
import { buildTree } from './tree.js';
import { buildEnvelope, ENV, CARD } from './envelope.js';
import { shaderTime, FinishShader } from './effects.js';
import { SoundScape } from './audio.js';
import { tween, wait, updateTweens, ease, clamp, damp, lerp } from './util.js';
import { batchStatic, disposeUnused } from './batch.js';
import { materialSwitch } from './cheapMaterials.js';
import { bakeLights, ensureBakedAttributes, bakedUniforms } from './bakedLights.js';
import { tierSettings, TIER_ORDER, QualityGovernor, FramePacer, guessTier, forcedTier, bloomSize, pixelRatioFor } from './quality.js';
import { WALK, STAND, PIANO_STAND, ARMCHAIR_STAND, move as moveWalk, stepToward, pickFloor, findPath, prepareWalk } from './walk.js';
import { createKeyboard } from './keyboard.js';
import { lightCandles } from './candles.js';
import { buildOpenBook } from './openBook.js';
import { createBookReader } from './bookReader.js';

// ============================================================================ Gast und Menü
const params = new URLSearchParams(location.search);
const urlGuest = (params.get('gast') || params.get('name') || '').trim().slice(0, 32);
let guestName = urlGuest;
let MENU = null;
let SEAL_MONOGRAM = '';
let MENU_IS_EXAMPLE = false;

async function loadMenu() {
  const r = await resolveMenu({
    hash: location.hash,
    loadFile: async () => {
      const res = await fetch('./menu.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      return res.json();
    },
    storage: (() => { try { return window.localStorage; } catch { return null; } })(),
    fallback: EXAMPLE_MENU,
  });
  MENU = r.menu;
  SEAL_MONOGRAM = r.monogram;
  MENU_IS_EXAMPLE = r.source === 'example';
  guestName = urlGuest || r.guest || '';
  return r;
}

const $ = (id) => document.getElementById(id);
const ui = {
  loader: $('loader'), intro: $('intro'), introName: $('introName'), introKicker: $('introKicker'), introNote: $('introNote'), enter: $('enterBtn'), skip: $('skipBtn'),
  hint: $('hint'), controls: $('controls'), music: $('musicBtn'), sound: $('soundBtn'), fs: $('fsBtn'),
  menu: $('menu'), menuCard: $('menuCard'), closeMenu: $('closeMenuBtn'), walk: $('walkBtn'), read: $('readBtn'),
};
const show = (el, on = true) => el.classList.toggle('visible', on);

function setHint(text, sub = '') {
  if (!text) { show(ui.hint, false); return; }
  ui.hint.innerHTML = '';
  const main = document.createElement('div');
  main.textContent = text;
  ui.hint.appendChild(main);
  if (sub) {
    const s = document.createElement('div');
    s.textContent = sub;
    s.style.cssText = 'font-size:.82rem;opacity:.7;margin-top:.25rem;text-align:center';
    ui.hint.appendChild(s);
  }
  main.style.textAlign = 'center';
  show(ui.hint, true);
}

// ============================================================================ HTML-Menükarte
const CORNER_SVG = `<svg viewBox="0 0 46 46" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M3 43C3 18 8 6 22 4c9-1 16 0 21-1"/><path d="M10 30c0-14 9-17 14-12 3 3 0 7-3 5"/><path d="M30 10C16 10 12 19 16 24"/><circle cx="7" cy="7" r="2" fill="currentColor" stroke="none"/></svg>`;
const DIVIDER_SVG = `<svg class="divider" viewBox="0 0 150 22" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="M63 11c-9-6-17 6-27 0H4M87 11c9-6 17 6 27 0h32"/><circle cx="48" cy="8.5" r="3.4"/><circle cx="102" cy="8.5" r="3.4"/><path d="M75 4l5 7-5 7-5-7z" fill="currentColor"/></svg>`;
const DOTS_SVG = `<svg class="divider small" viewBox="0 0 70 12" fill="currentColor"><circle cx="23" cy="6" r="1.8"/><circle cx="35" cy="6" r="2.6"/><circle cx="47" cy="6" r="1.8"/></svg>`;

function buildMenuHTML() {
  const el = ui.menuCard;
  const paper = T.paperCanvas(600, 860, { color: '#efe3c8', seed: 51, edge: 0.2 });
  el.style.backgroundImage = `url(${paper.toDataURL('image/jpeg', 0.86)})`;
  el.innerHTML = buildMenuCardHTML(MENU, guestName, { example: MENU_IS_EXAMPLE });
}

function showBrokenLink() {
  show(ui.loader, false);
  ui.introKicker.textContent = 'Verzeihung';
  ui.introName.textContent = 'Dieser Link ist unvollständig';
  ui.introNote.textContent = 'Bitte den QR-Code noch einmal scannen oder den Link erneut öffnen.';
  ui.introNote.hidden = false;
  ui.enter.hidden = true;
  ui.skip.hidden = true;
  show(ui.intro, true);
}

// ============================================================================ Start
async function loadFonts() {
  const specs = [
    `400 60px "Pinyon Script"`, `400 30px "IM Fell English"`, `italic 400 30px "IM Fell English"`,
    `400 30px "IM Fell English SC"`, `500 30px "Cormorant Garamond"`, `italic 400 30px "Cormorant Garamond"`, `400 30px "Cormorant Garamond"`,
  ];
  try {
    await Promise.race([
      Promise.all(specs.map((s) => document.fonts.load(s, 'AaÄäÖöÜüß'))),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  } catch (e) { /* Schriften optional */ }
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

const sound = new SoundScape();

async function boot() {
  const candles = lightCandles(ui.loader);
  const [menuResult] = await Promise.all([loadMenu(), loadFonts()]);
  if (menuResult.error) { showBrokenLink(); return; }
  ui.introName.textContent = guestName || 'zum Weihnachtsmahl';
  if (MENU_IS_EXAMPLE) {
    ui.introNote.innerHTML = 'Beispielmenü – <a href="./editor.html">eigenes Menü erstellen</a>';
    ui.introNote.hidden = false;
  }
  buildMenuHTML();

  if (!webglAvailable()) {
    document.body.classList.add('no-webgl');
    show(ui.loader, false);
    openHtmlMenu();
    return;
  }
  // Ein Frame Luft, damit der Loader sichtbar ist, bevor die Texturen gerechnet werden
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  const app = new App();
  if (import.meta.env.DEV) window.__app = app;
  await app.init();
  await candles.finish();
  show(ui.loader, false);
  show(ui.intro, true);
}

// ============================================================================ Die Anwendung
class App {
  constructor() {
    this.state = 'loading';
    this.look = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };
    this.base = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 };
    this.cam = { pos: new THREE.Vector3(0, 1.62, DOOR.z + 3.4), yaw: 0, pitch: 0 };
    this.bob = 0;
    // wie weit der Raum zu hören und zu sehen ist: wächst mit dem Öffnen der Tür, bleibt drinnen bei 1
    this.roomK = 0;
    // Umhergehen: Blickrichtung, Ziel (Tippen) und gedrückte Tasten
    this.roam = { tYaw: 0, tPitch: 0, target: null, path: [], walked: 0, lastStep: 0, speed: 0 };
    this.keys = new Set();
    this.walkBtnMode = '';
    this.timer = new THREE.Timer();
  }

  async init() {
    const canvas = $('scene');
    pointShadowTaps(4);
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    // Qualitätsstufe: per Link erzwungen (?q=low|mid|high) oder aus dem Gerät geschätzt und danach laufend angepasst
    const forced = forcedTier(location.search);
    const device = deviceInfo(renderer);
    this.mobile = device.mobile;
    this.tier = forced || guessTier(device);
    // Handys und Tablets dürfen auf einen gleichmäßigen halben Takt ausweichen, statt die Stufe zu verlassen;
    // Rechner, die die mittlere Stufe nicht schaffen, rechnen sie im Sparmodus wie Handys (src/quality.js)
    this.governor = forced ? null : new QualityGovernor(this.tier, { halfRate: this.mobile, lean: !this.mobile });
    this.pixelRatio = this.tierPixelRatio();
    // ?fps: Bildraten-Anzeige; die App ist dann zum Messen über die Konsole als window.app erreichbar
    if (new URLSearchParams(location.search).has('fps')) { this.fpsMeter = createFpsMeter(device.gpu); window.app = this; this.bakedUniforms = bakedUniforms; }
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    T.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x050302);
    scene.fog = new THREE.FogExp2(0x0a0604, 0.035);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.02, 60);
    scene.add(this.camera);

    // Warme Umgebung für Spiegelungen auf Messing, Gold und Kugeln
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x080403);
    const glow = (color, x, y, z, s) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial({ color }));
      m.position.set(x, y, z);
      envScene.add(m);
    };
    glow(new THREE.Color(6, 2.5, 0.8), 0, -0.5, -4, 2);
    glow(new THREE.Color(1.5, 0.9, 0.5), -3, 1, -2, 1.2);
    glow(new THREE.Color(0.8, 0.5, 0.3), 2, 2.5, 2, 1.5);
    glow(new THREE.Color(0.3, 0.35, 0.5), 4, 1, -1, 1.2);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.6;

    const room = (this.room = buildRoom({ scene, pixelRatio: this.pixelRatio, guestName, lowDetail: this.tier === 'low' }));
    // Die Schlittentextur jetzt zur Grafikkarte schicken, sonst ruckelt es, wenn das Gespann erscheint
    renderer.initTexture(room.sleighTexture);
    // Flurlicht und Handlicht sind dasselbe Licht: jedes Punktlicht kostet auf schwachen Geräten
    // spürbar, auch mit Stärke 0, und ein zusätzliches oder wegfallendes Licht erzwingt neue
    // Shader. Ist die Tür hinter dem Gast zu, wird das Flurlicht zum Licht „aus der Hand“.
    this.handLight = room.hallLight;
    const tree = (this.tree = buildTree({ scene, pixelRatio: this.pixelRatio, glowTex: room.glowTex }));
    // In der mittleren und niedrigen Stufe fehlt dieses Licht; vor der Tür leuchtet dann das Baumlicht den Flur
    // aus (der Baum ist hinter der geschlossenen Tür nicht zu sehen). Die Zahl der Lichter bleibt gleich.
    this.treeLight = tree.light;
    this.treeLightHome = { parent: tree.light.parent, pos: tree.light.position.clone(), color: tree.light.color.clone(), intensity: tree.light.intensity };
    this.updaters = [...room.updaters, ...tree.updaters];
    // Pianino: Klaviatur zum Spielen, gedrückte Tasten bewegen sich auch am Instrument
    this.piano = room.piano;
    this.pianoKeys = createKeyboard({
      onNoteOn: (m) => { sound.pianoNoteOn(m); this.piano.press(m, true); },
      onNoteOff: (m) => { sound.pianoNoteOff(m); this.piano.press(m, false); },
    });
    this.pixelRatioTargets = [...room.pixelRatioTargets, ...tree.pixelRatioTargets];

    // Schatten des Kaminfeuers, gebackene Kontaktschatten und echte Raumspiegelung
    this.fireLight = room.fireLight;
    this.fireLightBase = room.fireLight.position.clone();
    this.shadowFlicker = this.settings().shadowFlicker;
    this.shadowFrame = 0;
    this.optionalLights = room.optionalLights;
    setupFireShadows(renderer, scene, room.fireLight);
    this.setExtraLights(this.settings().extraLights);
    this.setFireShadow(this.settings().fireShadow);
    // schwache Geräte: Kontaktschatten und Raumspiegelung kleiner vorberechnen (Laden geht schneller)
    const light = this.tier === 'low';
    bakeContactShadow(renderer, scene, {
      center: new THREE.Vector3(0, 0.0075, 0), width: ROOM.w, depth: ROOM.d, height: 0.5, res: light ? 512 : 1024, blur: light ? 1.8 : 3.2, opacity: 0.92,
    });
    bakeContactShadow(renderer, scene, {
      center: new THREE.Vector3(TABLE.x, room.tableTopY + 0.0006, TABLE.z), width: TABLE.r * 2, depth: TABLE.r * 2,
      height: 0.2, res: light ? 256 : 512, blur: light ? 1.3 : 2.2, opacity: 0.85, circle: true,
    });
    captureRoomEnvironment(renderer, scene, new THREE.Vector3(TABLE.x, 1.55, TABLE.z + 0.2), { intensity: 0.9, size: light ? 128 : 256 });
    const moved = this.findMoved();
    if (!(import.meta.env.DEV && new URLSearchParams(location.search).has('nobatch'))) this.batchScene(moved);
    // Licht der Nebenlichter in die festen Teile backen; was sich bewegt, bekommt keins
    const isStatic = (o) => { for (let p = o; p; p = p.parent) if (moved.has(p) || p.userData.dynamic) return false; return true; };
    const bakeStart = performance.now();
    this.updateBakedLight = bakeLights(scene, room.bakeLights, { isStatic });
    if (import.meta.env.DEV) console.info(`[Licht gebacken] ${(performance.now() - bakeStart).toFixed(0)} ms`, this.updateBakedLight.stats);
    renderer.shadowMap.needsUpdate = true;

    // Umschlag auf dem Teller
    this.envelope = buildEnvelope({ guestName, monogram: SEAL_MONOGRAM, menu: MENU });
    scene.add(this.envelope.root);
    this.placeEnvelopeOnTable();
    // dezenter Lichtschein, der zum Antippen einlädt
    this.envGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.44), new THREE.MeshBasicMaterial({
      map: room.glowTex, color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.envGlow.rotation.x = -Math.PI / 2;
    this.envGlow.position.copy(this.envTablePos).add(new THREE.Vector3(0, -0.004, 0));
    scene.add(this.envGlow);

    // Zielmarke auf dem Boden beim Umhergehen
    this.walkMarker = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.19, 48), new THREE.MeshBasicMaterial({
      color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.walkMarker.rotation.x = -Math.PI / 2;
    this.walkMarker.position.y = 0.014;
    this.walkMarker.visible = false;
    scene.add(this.walkMarker);
    ensureBakedAttributes(scene);

    // Günstige Materialien für die niedrige Stufe; Spiegelung und Kontaktschatten sind schon
    // mit den vollen Materialien gerechnet
    this.materials = materialSwitch(scene);
    this.materials.set(this.settings().cheapMaterials);

    // Nachbearbeitung
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.settings().msaa });
    const composer = (this.composer = new EffectComposer(renderer, rt));
    composer.setPixelRatio(this.pixelRatio);
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2), 0.42, 0.5, 0.95);
    // Leuchten unabhängig von der Auflösungsstufe immer gleich fein rechnen (sonst flackern kleine Lichter)
    const bloomSetSize = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => bloomSetSize(...bloomSize(w, h, this.pixelRatio, this.settings().bloomScale));
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    this.finish = new ShaderPass(FinishShader);
    this.finish.uniforms.uFade.value = 0;
    composer.addPass(this.finish);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    this.setupInput();
    this.setupUI();

    // Startposition: im Flur vor der Tür
    this.cam.pos.set(0, 1.55, DOOR.z + 4.1);
    this.setLookAt(this.cam, this.cam.pos, new THREE.Vector3(0, 1.3, DOOR.z));
    this.room.door.setOpen(0);

    // Shader vorab übersetzen (parallel, wo der Browser es kann), damit es beim ersten Umsehen nicht ruckelt
    await this.compileScene();
    this.state = 'door';
    this.pacer = new FramePacer({ maxFps: 60, roundUp: this.mobile });
    renderer.setAnimationLoop((ts) => this.frame(ts));
    tween(2.2, (k) => (this.finish.uniforms.uFade.value = k), ease.outCubic);
    // Lichter und Materialien der anderen Stufen im Hintergrund vorbereiten, damit ein Stufenwechsel nicht hakt
    if (this.governor) this.precompileTierVariants();
    document.addEventListener('visibilitychange', () => this.governor?.hold(1.5));
  }

  // Was sich bewegt, findet ein Probelauf: alle Updater zu mehreren Zeitpunkten und die Tür halb
  // offen; was dabei seine Lage oder Sichtbarkeit ändert, bleibt beim Zusammenfassen einzeln und
  // bekommt kein vorberechnetes Licht. Tür und Uhrzeiger sind zusätzlich ausdrücklich markiert.
  findMoved() {
    const scene = this.scene;
    const seen = new Map();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => seen.set(o, { m: o.matrixWorld.clone(), v: o.visible }));
    const changed = new Set();
    const check = () => {
      scene.updateMatrixWorld(true);
      for (const [o, s] of seen) if (o.visible !== s.v || !o.matrixWorld.equals(s.m)) changed.add(o);
    };
    for (const t of [0.37, 1.91, 4.6, 7.3, 12.9]) { for (const u of this.updaters) u(0.05, t); check(); }
    this.room.door.setOpen(0.6); check();
    this.room.door.setOpen(0);
    return changed;
  }

  // Unbewegliche Teile zusammenfassen (src/batch.js)
  batchScene(changed) {
    const scene = this.scene;
    const regions = scene.children.filter((o) => o.isGroup).map((root) => ({ root }));
    regions.push({ root: scene, shallow: true, cell: 2.5 });
    const { before, after, dropped } = batchStatic(regions, { moved: (o) => changed.has(o) });
    disposeUnused(scene, dropped);
    if (import.meta.env.DEV) console.info(`[Zusammenfassen] ${before} Teile → ${after}, bewegt: ${changed.size}`);
  }

  // Lampe, Türschein, Glutlicht und Kerzenschein als echte Lichter oder vorberechnet (ihr Glühen bleibt sichtbar)
  setExtraLights(on) {
    for (const l of this.optionalLights) l.visible = on;
    this.placeTreeLight();
  }

  setFireShadow(on) {
    this.fireLight.castShadow = on;
    this.renderer.shadowMap.needsUpdate = true;
  }

  // Baumlicht am Baum oder, solange man ohne Flurlicht vor der geschlossenen Tür steht, im Flur
  placeTreeLight() {
    const l = this.treeLight, home = this.treeLightHome;
    const inHall = (this.state === 'loading' || this.state === 'door') && !this.handLight.visible;
    if (inHall) {
      this.handLight.getWorldPosition(l.position);
      this.scene.add(l);
      l.color.copy(this.handLight.color);
      l.intensity = 2.2;
    } else if (l.parent !== home.parent) {
      home.parent.add(l);
      l.position.copy(home.pos);
      l.color.copy(home.color);
      l.intensity = home.intensity;
    }
  }

  // Einstellungen einer Stufe auf diesem Gerät (src/quality.js), im Sparmodus oder ohne
  settings(name = this.tier, lean = !!this.governor?.lean) {
    this.tierCache ||= new Map();
    const id = `${name}|${lean}`;
    if (!this.tierCache.has(id)) this.tierCache.set(id, tierSettings(name, { mobile: this.mobile, lean }));
    return this.tierCache.get(id);
  }

  // Renderauflösung für die aktuelle Stufe und Fenstergröße
  tierPixelRatio() {
    return pixelRatioFor(this.tier, {
      dpr: window.devicePixelRatio || 1, width: window.innerWidth, height: window.innerHeight, mobile: this.mobile,
      settings: this.settings(),
    });
  }

  // Shader für das Ziel übersetzen, in das wirklich gerendert wird (Puffer der Nachbearbeitung:
  // ohne Tonemapping, linearer Farbraum), sonst passen die vorab übersetzten Programme nicht.
  // compile() arbeitet sofort; erst das Warten auf den Grafiktreiber läuft im Hintergrund.
  compileScene() {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.composer.readBuffer);
    const done = r.compileAsync(this.scene, this.camera);
    r.setRenderTarget(prev);
    return done;
  }

  // Licht- und Materialzustand der anderen Stufen kurz einschalten, übersetzen und sofort zurück;
  // dazwischen wird kein Bild gezeigt. Die Programme bleiben am Material zwischengespeichert.
  async precompileTierVariants() {
    const q = this.settings();
    const key = (v) => `${v.extraLights}|${v.fireShadow}|${v.cheapMaterials}`;
    const seen = new Set([key(q)]);
    const done = [];
    const variants = TIER_ORDER.map((name) => this.settings(name, false));
    if (this.governor?.opts.canLean) variants.push(...TIER_ORDER.map((name) => this.settings(name, true)));
    for (const v of variants) {
      if (seen.has(key(v))) continue;
      seen.add(key(v));
      this.setExtraLights(v.extraLights);
      this.setFireShadow(v.fireShadow);
      this.materials.set(v.cheapMaterials);
      done.push(this.compileScene());
    }
    this.setExtraLights(q.extraLights);
    this.setFireShadow(q.fireShadow);
    this.materials.set(q.cheapMaterials);
    try { await Promise.all(done); } catch { /* nur Vorbereitung */ }
  }

  // Qualitätsstufe übernehmen
  applyTier(name) {
    const q = this.settings(name);
    this.tier = name;
    this.setExtraLights(q.extraLights);
    this.setFireShadow(q.fireShadow);
    this.materials.set(q.cheapMaterials);
    if (this.shadowFlicker !== q.shadowFlicker) {
      this.shadowFlicker = q.shadowFlicker;
      this.fireLight.position.copy(this.fireLightBase);
      this.renderer.shadowMap.needsUpdate = true;
    }
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== q.msaa) { rt.samples = q.msaa; rt.dispose(); }
    }
    this.resize();
    if (import.meta.env.DEV) console.info('[Qualität]', name);
  }

  // ---------------------------------------------------------------- Kamera
  setLookAt(target, from, to) {
    const d = new THREE.Vector3().subVectors(to, from).normalize();
    target.yaw = Math.atan2(-d.x, -d.z);
    target.pitch = Math.asin(clamp(d.y, -1, 1));
  }

  applyCamera() {
    const c = this.camera;
    c.position.copy(this.cam.pos);
    if (this.bobAmp) c.position.y += (Math.abs(Math.sin(this.bob * Math.PI)) - 0.5) * 0.022 * this.bobAmp;
    const e = new THREE.Euler(this.cam.pitch + this.look.pitch, this.cam.yaw + this.look.yaw, 0, 'YXZ');
    c.quaternion.setFromEuler(e);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Hochformat: weiterer vertikaler Blickwinkel, damit genug vom Raum sichtbar ist
    this.camera.fov = aspect < 1 ? clamp(lerp(66, 56, aspect), 54, 68) : clamp(56 - (aspect - 1) * 8, 44, 56);
    this.camera.updateProjectionMatrix();
    this.pixelRatio = this.tierPixelRatio();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    for (const m of this.pixelRatioTargets) m.uniforms.uPixelRatio.value = this.pixelRatio;
    if (this.state === 'table' || this.state === 'cardOnTable') this.computeSeat();
    if (this.state === 'piano') this.pianoPose = this.computePianoSeat();
    if (this.state === 'armchair' || this.state === 'reading') this.chairPose = this.computeArmchairSeat();
  }

  // Sitzposition am Tisch; Neigung so, dass der Umschlag im unteren Bilddrittel liegt
  computeSeat() {
    const pos = new THREE.Vector3(TABLE.x, 1.27, TABLE.z + 1.2);
    const halfV = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const toEnv = new THREE.Vector3().subVectors(this.envTablePos, pos);
    const envPitch = Math.atan2(toEnv.y, Math.hypot(toEnv.x, toEnv.z));
    const seat = { pos, yaw: 0, pitch: envPitch + halfV * 0.45 };
    this.base = seat;
    return seat;
  }

  // ---------------------------------------------------------------- Umschlag
  placeEnvelopeOnTable() {
    const env = this.envelope;
    this.envTablePos = new THREE.Vector3(TABLE.x + 0.005, TABLE.h + 0.0215, TABLE.z + 0.38);
    env.root.position.copy(this.envTablePos);
    // Adressseite nach oben, Oberkante vom Betrachter weg
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, -1).normalize(), Math.PI);
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.06);
    env.root.quaternion.copy(yaw.multiply(q));
    this.envTableQuat = env.root.quaternion.clone();
  }

  // Entfernung vor der Kamera, in der ein Objekt (w×h) den Bildschirm zu „fill“ ausfüllt
  fitDistance(w, h, fill) {
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const vw = vh * this.camera.aspect;
    return Math.max(h / (vh * fill), w / (vw * fill));
  }

  poseInFront(dist, offsetY = 0) {
    const cam = this.camera;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    return { pos: cam.position.clone().addScaledVector(fwd, dist).addScaledVector(up, offsetY), quat: cam.quaternion.clone() };
  }

  async openEnvelope() {
    if (this.state !== 'table') return;
    this.state = 'opening';
    setHint('');
    const env = this.envelope;
    // Blick sanft zurück zur Mitte
    const y0 = this.look.tYaw, p0 = this.look.tPitch;
    tween(0.9, (k) => { this.look.tYaw = lerp(y0, 0, k); this.look.tPitch = lerp(p0, 0, k); });
    tween(0.6, (k) => (this.envGlow.material.opacity = (1 - k) * this.envGlow.material.opacity));
    await wait(0.15);

    tween(1.6, (k) => (this.handLight.intensity = k * 0.5), ease.inOutSine);
    // 1) Aufheben und umdrehen
    sound.rustle(0.8, 0.14);
    const startPos = env.root.position.clone();
    const startQuat = env.root.quaternion.clone();
    const holdDist = this.fitDistance(ENV.w * 1.08, ENV.h * 1.08, 0.78);
    const lift = startPos.clone().add(new THREE.Vector3(0, 0.18, 0.05));
    await tween(1.6, (k) => {
      const target = this.poseInFront(holdDist, -0.02 * holdDist);
      // quadratische Bezierkurve: Tisch → angehoben → vor die Augen
      const a = startPos.clone().lerp(lift, k), b = lift.clone().lerp(target.pos, k);
      env.root.position.copy(a.lerp(b, k));
      env.root.quaternion.slerpQuaternions(startQuat, target.quat, ease.inOutSine(k));
    }, ease.inOutCubic);
    // ab jetzt an die Kamera hängen, damit kleine Kamerabewegungen mitgehen
    this.camera.attach(env.root);

    // 2) Siegel bricht
    await wait(0.35);
    sound.sealCrack();
    if (navigator.vibrate) navigator.vibrate(12);
    env.breakSeal(this.scene);
    const base = env.root.position.clone();
    await tween(0.25, (k) => {
      env.root.position.copy(base).add(new THREE.Vector3(Math.sin(k * 40) * 0.002 * (1 - k), 0, 0));
    }, ease.linear);

    // 3) Lasche öffnen
    sound.rustle(0.6, 0.1, 2600);
    await tween(1.1, (k) => env.setFlap(k), ease.inOutCubic);

    // 4) Karte herausziehen, Umschlag sinkt dabei etwas
    sound.slide(1.4);
    const envStart = env.root.position.clone();
    await tween(1.5, (k) => {
      env.card.position.y = -0.004 + k * ENV.h * 0.8;
      env.root.position.copy(envStart).add(new THREE.Vector3(0, -k * ENV.h * 0.45, 0));
    }, ease.inOutCubic);

    // 5) Karte nach vorn holen, Umschlag verschwindet nach unten
    this.scene.attach(env.card);
    const card = env.card;
    const cStartPos = card.position.clone();
    const cStartQuat = card.quaternion.clone();
    const readDist = this.fitDistance(CARD.w, CARD.h, 0.9);
    const envDrop = env.root.position.clone();
    sound.rustle(0.5, 0.08, 3800);
    await tween(1.3, (k) => {
      const target = this.poseInFront(readDist);
      card.position.lerpVectors(cStartPos, target.pos, k);
      card.position.y += Math.sin(k * Math.PI) * 0.03;
      card.quaternion.slerpQuaternions(cStartQuat, target.quat, k);
      env.root.position.copy(envDrop).add(new THREE.Vector3(0, -k * k * 0.4, 0.02 * k));
    }, ease.inOutCubic);
    env.root.visible = false;
    this.readPose = true;
    this.openHtml();
  }

  openHtml() {
    this.state = 'menu';
    this.menuSince = performance.now();
    openHtmlMenu();
    show(ui.controls, true);
    // 3D-Karte ausblenden, sobald die HTML-Karte sichtbar ist
    setTimeout(() => { if (this.state === 'menu') this.envelope.card.visible = false; }, 950);
  }

  async closeMenu() {
    if (this.state !== 'menu') return;
    this.state = 'closing';
    const card = this.envelope.card;
    card.visible = true;
    // Karte steht noch vor der Kamera
    const readDist = this.fitDistance(CARD.w, CARD.h, 0.9);
    const p = this.poseInFront(readDist);
    card.position.copy(p.pos);
    card.quaternion.copy(p.quat);
    show(ui.menu, false);
    ui.menu.setAttribute('aria-hidden', 'true');
    await wait(0.5);
    // Karte auf den Teller legen, Umschlag geöffnet daneben
    const env = this.envelope;
    if (!this.envRestPlaced) {
      this.scene.attach(env.root);
      env.root.visible = true;
      // freie Stelle links vorn: zwischen eigener Gabel, Besteck des Nachbarn und Tischkante,
      // Lasche zeigt nach links (nicht unter das Glas des Nachbarn)
      env.root.position.set(TABLE.x - 0.28, TABLE.h + 0.004, TABLE.z + 0.56);
      env.root.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 1.2));
      env.setFlap(0.96);
      this.envRestPlaced = true;
    }
    const restPos = new THREE.Vector3(TABLE.x + 0.01, TABLE.h + 0.0215, TABLE.z + 0.37);
    const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -0.05));
    const sp = card.position.clone(), sq = card.quaternion.clone();
    sound.rustle(0.5, 0.08, 3600);
    await tween(1.3, (k) => {
      card.position.lerpVectors(sp, restPos, k);
      card.position.y += Math.sin(k * Math.PI) * 0.05;
      card.quaternion.slerpQuaternions(sq, restQuat, k);
    }, ease.inOutCubic);
    tween(0.8, (k) => (this.handLight.intensity = (1 - k) * 0.5));
    this.state = 'cardOnTable';
    setHint('Die Karte antippen, um sie erneut zu lesen', 'zum Umsehen wischen');
  }

  async reopenCard() {
    if (this.state !== 'cardOnTable') return;
    this.state = 'opening';
    setHint('');
    const y0 = this.look.tYaw, p0 = this.look.tPitch;
    tween(0.9, (k) => { this.look.tYaw = lerp(y0, 0, k); this.look.tPitch = lerp(p0, 0, k); });
    const card = this.envelope.card;
    tween(1.3, (k) => (this.handLight.intensity = k * 0.5));
    const sp = card.position.clone(), sq = card.quaternion.clone();
    const readDist = this.fitDistance(CARD.w, CARD.h, 0.9);
    sound.rustle(0.5, 0.08, 3600);
    await tween(1.3, (k) => {
      const target = this.poseInFront(readDist);
      card.position.lerpVectors(sp, target.pos, k);
      card.position.y += Math.sin(k * Math.PI) * 0.05;
      card.quaternion.slerpQuaternions(sq, target.quat, k);
    }, ease.inOutCubic);
    this.openHtml();
  }

  // ---------------------------------------------------------------- Tür & Gang zum Tisch
  async enter() {
    if (this.state !== 'door') return;
    this.state = 'walking';
    this.placeTreeLight();
    show(ui.intro, false);
    sound.doorLatch();
    await wait(0.35);
    sound.doorCreak(2.3);
    tween(2.4, (k) => { this.roomK = k; this.room.door.setOpen(k); }, ease.inOutCubic);
    await wait(1.1);

    // Gang: Flur → Türschwelle → in den Raum → an den Tisch setzen
    const seat = this.computeSeat();
    const path = new THREE.CatmullRomCurve3([
      this.cam.pos.clone(),
      new THREE.Vector3(0, 1.62, DOOR.z + 1.4),
      new THREE.Vector3(0.05, 1.62, DOOR.z - 0.6),
      new THREE.Vector3(0.25, 1.56, TABLE.z + 2.3),
      new THREE.Vector3(0.1, 1.34, seat.pos.z + 0.25),
      seat.pos.clone(),
    ], false, 'centripetal');
    const startYaw = this.cam.yaw, startPitch = this.cam.pitch;
    // Blickziel wandert: Tür → Kamin → Baum (kurz) → Tisch
    const lookPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.42, DOOR.z),
      new THREE.Vector3(0, 1.3, FIREPLACE.z),
      new THREE.Vector3(-0.8, 1.2, FIREPLACE.z + 0.5),
      new THREE.Vector3(0, 0.9, FIREPLACE.z + 1),
    ]);
    let lastStep = 0, doorClosing = false;
    const walkDur = 7.2;
    await tween(walkDur, (k, raw) => {
      path.getPointAt(k, this.cam.pos);
      // gut im Raum, außer Reichweite des Türblatts: Tür fällt hinter dem Gast ins Schloss
      if (!doorClosing && this.cam.pos.z < DOOR.z - 1.5) { doorClosing = true; this.closeDoor(); }
      const lt = lookPath.getPointAt(Math.min(1, k * 1.15));
      const tmp = {};
      this.setLookAt(tmp, this.cam.pos, lt);
      // zum Ende hin auf die Sitz-Blickrichtung einschwenken
      const settle = ease.inOutCubic(clamp((k - 0.72) / 0.28, 0, 1));
      const intro = ease.inOutCubic(clamp(k / 0.12, 0, 1));
      this.cam.yaw = lerp(lerp(startYaw, tmp.yaw, intro), seat.yaw, settle);
      this.cam.pitch = lerp(lerp(startPitch, tmp.pitch, intro), seat.pitch, settle);
      // Schritte (Kopfwippen + Geräusch), beim Hinsetzen ausklingend
      const walking = 1 - settle;
      this.bob = raw * walkDur * 1.8;
      const step = Math.floor(this.bob);
      if (step !== lastStep && walking > 0.3) { sound.footstep(); lastStep = step; }
      this.bobAmp = walking;
    }, ease.inOutSine);
    this.bobAmp = 0;
    this.state = 'table';
    show(ui.controls, true);
    tween(1.5, (k) => (this.envGlow.material.opacity = k * 0.22), ease.outCubic);
    setTimeout(() => { if (this.state === 'table') setHint('Den Brief antippen, um ihn zu öffnen', 'zum Umsehen wischen'); }, 600);
  }

  closeDoor() {
    sound.doorCreak(1.6);
    tween(1.8, (k) => this.room.door.setOpen(1 - k), ease.inOutCubic).then(() => {
      sound.doorLatch();
      this.takeHallLight();
    });
  }

  // Flurlicht als sanftes Licht „aus der Hand“ an die Kamera holen, nur beim Lesen hell
  takeHallLight() {
    const l = this.handLight;
    if (l.parent === this.camera) return;
    l.removeFromParent();
    l.color.set(0xffc890);
    l.intensity = 0;
    l.position.set(0.12, 0.18, 0.05);
    this.camera.add(l);
  }

  // ---------------------------------------------------------------- Umhergehen
  async standUp() {
    if (this.state !== 'table' && this.state !== 'cardOnTable') return;
    this.seatState = this.state;
    this.state = 'standing';
    setHint('');
    const glow0 = this.envGlow.material.opacity;
    tween(0.6, (k) => (this.envGlow.material.opacity = glow0 * (1 - k)));
    // bisheriges Umsehen in die Kamera übernehmen
    this.cam.yaw += this.look.yaw;
    this.cam.pitch += this.look.pitch;
    this.look.yaw = this.look.tYaw = this.look.pitch = this.look.tPitch = 0;
    const from = this.cam.pos.clone();
    const to = new THREE.Vector3(STAND.x, WALK.eye, STAND.z);
    const y0 = this.cam.yaw, p0 = this.cam.pitch;
    const yaw1 = clamp(y0, -0.9, 0.9), pitch1 = -0.12;
    sound.footstep();
    prepareWalk();
    await tween(1.2, (k) => {
      this.cam.pos.lerpVectors(from, to, k);
      this.cam.pos.y += Math.sin(k * Math.PI) * 0.04;
      this.cam.yaw = lerp(y0, yaw1, k);
      this.cam.pitch = lerp(p0, pitch1, k);
    }, ease.inOutCubic);
    sound.footstep();
    Object.assign(this.roam, { tYaw: this.cam.yaw, tPitch: this.cam.pitch, target: null, speed: 0 });
    this.state = 'roaming';
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse) setHint('Auf den Boden tippen, um hinzugehen', 'zum Umsehen wischen');
    else setHint('Gehen mit W A S D oder den Pfeiltasten', 'Maus ziehen zum Umsehen · auf den Boden klicken zum Hingehen');
    clearTimeout(this.roamHintTimer);
    this.roamHintTimer = setTimeout(() => { if (this.state === 'roaming') setHint(''); }, 6500);
  }

  async returnToSeat() {
    if (this.state !== 'roaming') return;
    this.state = 'returning';
    clearTimeout(this.roamHintTimer);
    setHint('');
    this.clearWalkTarget();
    this.walkMarker.visible = false;
    const seat = this.computeSeat();
    const p = this.cam.pos;
    // um Möbel herum neben den eigenen Stuhl, dort hinsetzen
    const approach = STAND;
    const pts = [p.clone()];
    const near = Math.hypot(p.x - approach.x, p.z - approach.z) < 0.3;
    if (!near) for (const w of findPath(p.x, p.z, approach.x, approach.z)) pts.push(new THREE.Vector3(w.x, WALK.eye, w.z));
    pts.push(new THREE.Vector3(TABLE.x + 0.3, 1.42, seat.pos.z + 0.12), seat.pos.clone());
    await this.walkAlong(pts, seat.yaw, seat.pitch);
    this.state = this.seatState || 'table';
    if (this.state === 'table') {
      tween(1.2, (k) => (this.envGlow.material.opacity = k * 0.22), ease.outCubic);
      setHint('Den Brief antippen, um ihn zu öffnen', 'zum Umsehen wischen');
    } else {
      setHint('Die Karte antippen, um sie erneut zu lesen', 'zum Umsehen wischen');
    }
  }

  // ---------------------------------------------------------------- Pianino
  // Sitzplatz auf der Klavierbank; der Blick zielt etwas unter Noten und Tasten, damit beide
  // über der eingeblendeten Klaviatur im oberen Bildteil liegen
  computePianoSeat() {
    const g = this.piano.group;
    g.updateMatrixWorld();
    const pos = g.localToWorld(this.piano.seatEye.clone());
    const look = {};
    this.setLookAt(look, pos, g.localToWorld(this.piano.lookAt.clone()));
    const halfV = THREE.MathUtils.degToRad(this.camera.fov / 2);
    return { pos, yaw: look.yaw, pitch: look.pitch - halfV * 0.3 };
  }

  async sitAtPiano() {
    if (this.state !== 'roaming') return;
    this.state = 'toPiano';
    clearTimeout(this.roamHintTimer);
    setHint('');
    this.clearWalkTarget();
    this.walkMarker.visible = false;
    const seat = this.computePianoSeat();
    const p = this.cam.pos;
    const pts = [p.clone()];
    if (Math.hypot(p.x - PIANO_STAND.x, p.z - PIANO_STAND.z) > 0.3) {
      for (const w of findPath(p.x, p.z, PIANO_STAND.x, PIANO_STAND.z)) pts.push(new THREE.Vector3(w.x, WALK.eye, w.z));
    }
    // vor der Bank absenken und hinsetzen
    pts.push(new THREE.Vector3(seat.pos.x, 1.42, (PIANO_STAND.z + seat.pos.z) / 2), seat.pos.clone());
    await this.walkAlong(pts, seat.yaw, seat.pitch);
    this.pianoPose = seat;
    this.look.yaw = this.look.tYaw = this.look.pitch = this.look.tPitch = 0;
    this.state = 'piano';
    sound.hushMusic(true);
    document.body.classList.add('at-piano');
    this.pianoKeys.show(true);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse) setHint('Auf den Tasten spielen', 'mit mehreren Fingern zugleich');
    else setHint('Spielen mit der Maus oder den Tasten A bis Ä', 'Pfeiltasten wechseln die Oktave · Esc zum Aufstehen');
    clearTimeout(this.roamHintTimer);
    this.roamHintTimer = setTimeout(() => { if (this.state === 'piano') setHint(''); }, 7000);
  }

  async leavePiano() {
    if (this.state !== 'piano') return;
    this.state = 'leavingPiano';
    clearTimeout(this.roamHintTimer);
    setHint('');
    this.pianoKeys.show(false);
    document.body.classList.remove('at-piano');
    sound.pianoAllOff();
    sound.hushMusic(false);
    this.cam.yaw += this.look.yaw;
    this.cam.pitch += this.look.pitch;
    this.look.yaw = this.look.tYaw = this.look.pitch = this.look.tPitch = 0;
    const from = this.cam.pos.clone();
    const to = new THREE.Vector3(PIANO_STAND.x, WALK.eye, PIANO_STAND.z);
    const p0 = this.cam.pitch;
    sound.footstep();
    await tween(1.2, (k) => {
      this.cam.pos.lerpVectors(from, to, k);
      this.cam.pos.y += Math.sin(k * Math.PI) * 0.04;
      this.cam.pitch = lerp(p0, -0.12, k);
    }, ease.inOutCubic);
    sound.footstep();
    Object.assign(this.roam, { tYaw: this.cam.yaw, tPitch: this.cam.pitch, target: null, path: [], speed: 0 });
    this.state = 'roaming';
  }

  // ---------------------------------------------------------------- Ohrensessel
  // Sitzplatz im Ohrensessel: Blick in den Raum, leicht zur Kaminseite gewandt
  computeArmchairSeat() {
    const g = this.room.armchair;
    g.updateMatrixWorld();
    const pos = g.localToWorld(new THREE.Vector3(0, 1.1, 0.12));
    const look = {};
    this.setLookAt(look, pos, g.localToWorld(new THREE.Vector3(-0.6, 0.85, 1.6)));
    // Auf schmalen Bildschirmen so weit zur Seite drehen, dass der Beistelltisch mit dem
    // Gedichtband am Bildrand bleibt (dort wird er angetippt)
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;
    const rel = angleDiff(look.yaw, Math.atan2(pos.x - SIDE_TABLE.x, pos.z - SIDE_TABLE.z));
    const keep = Math.atan(0.8 * tan);
    if (Math.abs(rel) > keep) look.yaw += rel - Math.sign(rel) * keep;
    return { pos, yaw: look.yaw, pitch: look.pitch };
  }

  async sitInArmchair() {
    if (this.state !== 'roaming') return;
    this.state = 'toArmchair';
    this.chairHinted = true;
    clearTimeout(this.roamHintTimer);
    setHint('');
    this.clearWalkTarget();
    this.walkMarker.visible = false;
    const seat = this.computeArmchairSeat();
    const p = this.cam.pos;
    const pts = [p.clone()];
    if (Math.hypot(p.x - ARMCHAIR_STAND.x, p.z - ARMCHAIR_STAND.z) > 0.3) {
      for (const w of findPath(p.x, p.z, ARMCHAIR_STAND.x, ARMCHAIR_STAND.z)) pts.push(new THREE.Vector3(w.x, WALK.eye, w.z));
    }
    // vor den Sessel treten, umdrehen und hineinsinken
    const front = this.room.armchair.localToWorld(new THREE.Vector3(0, 0, 0.75));
    pts.push(new THREE.Vector3(front.x, 1.5, front.z), seat.pos.clone());
    await this.walkAlong(pts, seat.yaw, seat.pitch);
    this.chairPose = seat;
    this.look.yaw = this.look.tYaw = this.look.pitch = this.look.tPitch = 0;
    this.state = 'armchair';
    this.armchairHint();
    clearTimeout(this.roamHintTimer);
    this.roamHintTimer = setTimeout(() => { if (this.state === 'armchair') setHint(''); }, 6000);
  }

  armchairHint() {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse) setHint('Am Feuer ausruhen', 'Gedichtband antippen zum Lesen · zum Umsehen wischen');
    else setHint('Am Feuer ausruhen', 'Gedichtband anklicken zum Lesen · Maus ziehen zum Umsehen · Esc oder W A S D zum Aufstehen');
  }

  // ---------------------------------------------------------------- Gedichtband
  // Lage des Bandes vor den Augen: Deckel zur Kamera, Kopf oben, der Falz (center) in Bildmitte
  // far > 1 rückt es weiter weg (beim Aufklappen, damit die aufsteigende Hälfte nicht vor die Augen schlägt)
  bookPose(far = 1) {
    const ob = this.openBookModel;
    const dist = this.fitDistance(ob.pageRect.w, ob.pageRect.h, 0.8) * far;
    const p = this.poseInFront(dist);
    const quat = p.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    return { pos: p.pos.sub(ob.center.clone().applyQuaternion(quat)), quat };
  }

  async openBook() {
    if (this.state !== 'armchair') return;
    this.state = 'toBook';
    clearTimeout(this.roamHintTimer);
    setHint('');
    const book = this.room.poemBook;
    if (!this.openBookModel) {
      const ob = (this.openBookModel = buildOpenBook(book));
      this.scene.add(ob.group);
      // dieselben Materialvarianten wie das geschlossene Buch und der übrige Raum
      this.materials.add(ob.group);
      ensureBakedAttributes(ob.group);
      // Shader übersetzen, während das Buch angehoben wird (sonst stockt das Aufklappen);
      // aufgeschlagen, damit auch das Lesebändchen dabei ist, wie in compileScene() ins Ziel der Nachbearbeitung
      ob.setOpen(1);
      const r = this.renderer, prev = r.getRenderTarget();
      r.setRenderTarget(this.composer.readBuffer);
      r.compileAsync(ob.group, this.camera, this.scene).catch(() => {});
      r.setRenderTarget(prev);
      ob.setOpen(0);
      ob.group.visible = false;
    }
    const ob = this.openBookModel;
    this.bookRest = { parent: book.parent, pos: book.position.clone(), quat: book.quaternion.clone() };
    this.scene.attach(book);
    // vom Tisch heben und vor die Augen holen, der Blick kehrt dabei zur Mitte zurück
    const y0 = this.look.tYaw, p0 = this.look.tPitch;
    const sp = book.position.clone(), sq = book.quaternion.clone();
    sound.rustle(0.5, 0.06, 3400);
    await tween(1.2, (k) => {
      this.look.tYaw = lerp(y0, 0, k);
      this.look.tPitch = lerp(p0, 0, k);
      const t = this.bookPose(1.5);
      book.position.lerpVectors(sp, t.pos, k);
      book.position.y += Math.sin(k * Math.PI) * 0.05;
      book.quaternion.slerpQuaternions(sq, t.quat, k);
    }, ease.inOutCubic);
    // aufschlagen
    ob.group.position.copy(book.position);
    ob.group.quaternion.copy(book.quaternion);
    ob.setOpen(0);
    ob.group.visible = true;
    book.visible = false;
    sound.rustle(0.6, 0.08, 4200);
    await tween(0.9, (k) => {
      const t = this.bookPose(lerp(1.5, 1, k));
      ob.group.position.copy(t.pos);
      ob.group.quaternion.copy(t.quat);
      ob.setOpen(k);
    }, ease.inOutSine);
    this.state = 'reading';
    this.bookSince = performance.now();
    this.reader.show();
    setTimeout(() => { if (this.state === 'reading') ob.group.visible = false; }, 900);
  }

  async closeBook() {
    if (this.state !== 'reading') return;
    this.state = 'closingBook';
    const ob = this.openBookModel, book = this.room.poemBook, rest = this.bookRest;
    const t0 = this.bookPose();
    ob.group.position.copy(t0.pos);
    ob.group.quaternion.copy(t0.quat);
    ob.setOpen(1);
    ob.group.visible = true;
    this.reader.hide();
    await wait(0.35);
    sound.rustle(0.5, 0.07, 4000);
    await tween(0.8, (k) => {
      const t = this.bookPose(lerp(1, 1.5, k));
      ob.group.position.copy(t.pos);
      ob.group.quaternion.copy(t.quat);
      ob.setOpen(1 - k);
    }, ease.inOutSine);
    book.position.copy(ob.group.position);
    book.quaternion.copy(ob.group.quaternion);
    book.visible = true;
    ob.group.visible = false;
    // zurück an seinen Platz auf dem Stapel
    rest.parent.updateMatrixWorld();
    const endPos = rest.parent.localToWorld(rest.pos.clone());
    const endQuat = rest.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(rest.quat);
    const sp = book.position.clone(), sq = book.quaternion.clone();
    await tween(1.2, (k) => {
      book.position.lerpVectors(sp, endPos, k);
      book.position.y += Math.sin(k * Math.PI) * 0.05;
      book.quaternion.slerpQuaternions(sq, endQuat, k);
    }, ease.inOutCubic);
    rest.parent.add(book);
    book.position.copy(rest.pos);
    book.quaternion.copy(rest.quat);
    this.state = 'armchair';
  }

  async leaveArmchair() {
    if (this.state !== 'armchair') return;
    this.state = 'leavingArmchair';
    clearTimeout(this.roamHintTimer);
    setHint('');
    this.cam.yaw += this.look.yaw;
    this.cam.pitch += this.look.pitch;
    this.look.yaw = this.look.tYaw = this.look.pitch = this.look.tPitch = 0;
    const from = this.cam.pos.clone();
    const to = new THREE.Vector3(ARMCHAIR_STAND.x, WALK.eye, ARMCHAIR_STAND.z);
    const y0 = this.cam.yaw, p0 = this.cam.pitch;
    // beim Aufstehen zum Raum hin drehen
    const look = {};
    this.setLookAt(look, to, new THREE.Vector3(TABLE.x, WALK.eye, TABLE.z));
    const dy = Math.atan2(Math.sin(look.yaw - y0), Math.cos(look.yaw - y0)) * 0.85;
    sound.footstep();
    await tween(1.3, (k) => {
      this.cam.pos.lerpVectors(from, to, k);
      this.cam.pos.y += Math.sin(k * Math.PI) * 0.05;
      this.cam.yaw = y0 + dy * k;
      this.cam.pitch = lerp(p0, -0.12, k);
    }, ease.inOutCubic);
    sound.footstep();
    Object.assign(this.roam, { tYaw: this.cam.yaw, tPitch: this.cam.pitch, target: null, path: [], speed: 0 });
    this.state = 'roaming';
  }

  // Ist der Tipp auf dieses Möbel gegangen und nicht auf etwas davor?
  tappedObject(obj, floorHit) {
    const hit = this.raycaster.intersectObject(obj, true)[0];
    if (!hit) return false;
    if (!floorHit?.obstacle) return true;
    const o = this.raycaster.ray.origin;
    const dFloor = Math.hypot(floorHit.x - o.x, floorHit.z - o.z);
    const dObj = Math.hypot(hit.point.x - o.x, hit.point.z - o.z);
    return dObj < dFloor + 0.9;
  }

  // Gang entlang von Wegpunkten (Schritte, Kopfwippen, Blick in Gehrichtung); am Ende auf eine Blickrichtung einschwenken
  async walkAlong(pts, endYaw, endPitch) {
    const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const dur = clamp(path.getLength() / 1.25, 1.4, 7);
    const y0 = this.cam.yaw, p0 = this.cam.pitch;
    const tangent = new THREE.Vector3();
    let lastStep = 0, curYaw = y0;
    await tween(dur, (k, raw) => {
      path.getPointAt(k, this.cam.pos);
      // in Gehrichtung schauen, am Ende auf die Sitz-Blickrichtung einschwenken
      path.getTangentAt(Math.min(k + 0.02, 1), tangent);
      const walkYaw = Math.atan2(-tangent.x, -tangent.z);
      curYaw = curYaw + angleDiff(curYaw, walkYaw) * Math.min(1, raw * dur * 0.06 + 0.04);
      const intro = ease.inOutCubic(clamp(k / 0.15, 0, 1));
      const settle = ease.inOutCubic(clamp((k - 0.7) / 0.3, 0, 1));
      const yawWalk = y0 + angleDiff(y0, curYaw) * intro;
      this.cam.yaw = yawWalk + angleDiff(yawWalk, endYaw) * settle;
      this.cam.pitch = lerp(lerp(p0, -0.1, intro), endPitch, settle);
      const walking = 1 - settle;
      this.bob = raw * dur * 1.8;
      const step = Math.floor(this.bob);
      if (step !== lastStep && walking > 0.3) { sound.footstep(); lastStep = step; }
      this.bobAmp = walking;
    }, ease.inOutSine);
    this.bobAmp = 0;
    this.cam.yaw = endYaw;
  }

  setWalkTarget(x, z) {
    const path = findPath(this.cam.pos.x, this.cam.pos.z, x, z);
    if (!path.length) return;
    const p = path[path.length - 1];
    this.roam.path = path;
    this.roam.target = p;
    const m = this.walkMarker;
    m.position.x = p.x; m.position.z = p.z;
    m.visible = true;
    m.material.opacity = 0.75;
    m.scale.setScalar(0.6);
  }

  clearWalkTarget() {
    this.roam.target = null;
    this.roam.path = [];
  }

  // ein Frame Umhergehen: Tasten haben Vorrang vor dem angetippten Ziel
  updateRoam(dt, t) {
    const r = this.roam;
    const turn = (this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0);
    r.tYaw += turn * 1.7 * dt;
    this.cam.yaw = damp(this.cam.yaw, r.tYaw, 10, dt);
    this.cam.pitch = damp(this.cam.pitch, r.tPitch, 10, dt);

    const fwdKey = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafeKey = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const p = this.cam.pos;
    const x0 = p.x, z0 = p.z;
    let wantSpeed = 0;
    if (fwdKey || strafeKey) {
      this.clearWalkTarget();
      const sy = Math.sin(this.cam.yaw), cy = Math.cos(this.cam.yaw);
      let dx = -sy * fwdKey + cy * strafeKey, dz = -cy * fwdKey - sy * strafeKey;
      const len = Math.hypot(dx, dz);
      dx /= len; dz /= len;
      r.speed = damp(r.speed, WALK.speed, 8, dt);
      const q = moveWalk(p.x, p.z, dx * r.speed * dt, dz * r.speed * dt);
      p.x = q.x; p.z = q.z;
      wantSpeed = 1;
    } else if (r.target) {
      const wp = r.path[0];
      const last = r.path.length === 1;
      // Restweg bis zum Ziel für das Abbremsen
      let rest = Math.hypot(wp.x - p.x, wp.z - p.z);
      for (let i = 1; i < r.path.length; i++) rest += Math.hypot(r.path[i].x - r.path[i - 1].x, r.path[i].z - r.path[i - 1].z);
      // sanft anlaufen und vor dem Ziel abbremsen
      r.speed = Math.min(damp(r.speed, WALK.speed, 4, dt), WALK.speed * clamp(rest / 0.7, 0.18, 1));
      const s = stepToward(p.x, p.z, wp.x, wp.z, r.speed * dt);
      p.x = s.x; p.z = s.z;
      // Zwischenpunkte etwas früher abhaken, damit die Ecken weich werden
      const reached = s.done || (!last && Math.hypot(wp.x - p.x, wp.z - p.z) < 0.22);
      if (reached) r.path.shift();
      if (!r.path.length) this.clearWalkTarget();
      else wantSpeed = 1;
    } else {
      r.speed = 0;
    }
    p.y = WALK.eye;

    // Schritte und Kopfwippen nach zurückgelegtem Weg
    const moved = Math.hypot(p.x - x0, p.z - z0);
    r.walked += moved;
    this.bob = r.walked / 0.62;
    const step = Math.floor(this.bob);
    if (step !== r.lastStep && moved > 0) { sound.footstep(); r.lastStep = step; }
    this.bobAmp = damp(this.bobAmp || 0, wantSpeed && moved > 1e-4 ? 0.8 : 0, 6, dt);

    // in der Nähe des Pianinos einmal darauf hinweisen, dass man darauf spielen kann
    if (!this.pianoHinted && Math.hypot(p.x - PIANO_STAND.x, p.z - PIANO_STAND.z) < 1.5) {
      this.pianoHinted = true;
      const coarse = window.matchMedia?.('(pointer: coarse)').matches;
      setHint(coarse ? 'Das Klavier antippen, um zu spielen' : 'Auf das Klavier klicken, um zu spielen');
      clearTimeout(this.roamHintTimer);
      this.roamHintTimer = setTimeout(() => { if (this.state === 'roaming') setHint(''); }, 6000);
    }

    if (!this.chairHinted && Math.hypot(p.x - ARMCHAIR_STAND.x, p.z - ARMCHAIR_STAND.z) < 1.2) {
      this.chairHinted = true;
      const coarse = window.matchMedia?.('(pointer: coarse)').matches;
      setHint(coarse ? 'Den Sessel antippen, um am Feuer Platz zu nehmen' : 'Auf den Sessel klicken, um am Feuer Platz zu nehmen');
      clearTimeout(this.roamHintTimer);
      this.roamHintTimer = setTimeout(() => { if (this.state === 'roaming') setHint(''); }, 6000);
    }

    // Zielmarke: pulsiert, verblasst nach dem Ankommen
    const m = this.walkMarker;
    if (m.visible) {
      if (r.target) {
        m.scale.setScalar(damp(m.scale.x, 1 + Math.sin(t * 5) * 0.06, 10, dt));
      } else {
        m.material.opacity = damp(m.material.opacity, 0, 5, dt);
        m.scale.setScalar(m.scale.x + dt * 0.6);
        if (m.material.opacity < 0.01) m.visible = false;
      }
    }
  }

  // Knopf oben links: „aufstehen“ am Platz, „zurück zum Platz“ beim Umhergehen
  syncWalkButton() {
    const mode = this.state === 'table' || this.state === 'cardOnTable' || this.state === 'piano' || this.state === 'armchair' ? 'stand' : this.state === 'roaming' ? 'seat' : '';
    const read = this.state === 'armchair';
    if (read !== this.readBtnShown) { this.readBtnShown = read; show(ui.read, read); }
    if (mode === this.walkBtnMode) return;
    this.walkBtnMode = mode;
    if (mode) ui.walk.textContent = mode === 'stand' ? 'Aufstehen' : 'Zurück zum Platz';
    show(ui.walk, !!mode);
  }

  // ---------------------------------------------------------------- Eingabe
  setupInput() {
    const el = this.renderer.domElement;
    const ptr = { id: null, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: 0 };
    // jede Berührung beendet sofort die Drosselung am Platz (siehe calmThrottled)
    this.lastInput = -Infinity;
    const touched = () => (this.lastInput = performance.now());
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(type, touched, { passive: true, capture: true });
    el.addEventListener('pointerdown', (e) => {
      if (ptr.id !== null) return;
      this.pointerHeld = true;
      ptr.id = e.pointerId; ptr.x = ptr.sx = e.clientX; ptr.y = ptr.sy = e.clientY; ptr.t = performance.now(); ptr.moved = 0;
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== ptr.id) return;
      const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
      ptr.x = e.clientX; ptr.y = e.clientY;
      ptr.moved += Math.abs(dx) + Math.abs(dy);
      const k = 2.2 / Math.max(window.innerHeight, window.innerWidth);
      if (this.state === 'table' || this.state === 'cardOnTable' || this.state === 'piano' || this.state === 'armchair') {
        this.look.tYaw = clamp(this.look.tYaw + dx * k * 1.4, -1.2, 1.2);
        this.look.tPitch = clamp(this.look.tPitch + dy * k, -0.35, 0.55);
      } else if (this.state === 'roaming') {
        this.roam.tYaw += dx * k * 1.6;
        this.roam.tPitch = clamp(this.roam.tPitch + dy * k * 1.2, -1.1, 0.8);
      }
    });
    const end = (e) => {
      if (e.pointerId !== ptr.id) return;
      ptr.id = null;
      this.pointerHeld = false;
      const quick = performance.now() - ptr.t < 600;
      if (ptr.moved < 12 && quick) this.tap(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', (e) => { if (e.pointerId === ptr.id) { ptr.id = null; this.pointerHeld = false; } });
    this.raycaster = new THREE.Raycaster();

    // Tastatur (PC): WASD/Pfeiltasten; am Platz steht man damit auch auf
    const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.state === 'piano') { this.leavePiano(); return; }
      if (this.state === 'reading') {
        if (e.code === 'Escape') this.closeBook();
        else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); this.reader.turn(e.code === 'ArrowRight' ? 1 : -1); }
        return;
      }
      if (this.state === 'toBook' || this.state === 'closingBook') return;
      if (e.code === 'Escape' && this.state === 'armchair') { this.leaveArmchair(); return; }
      if (!MOVE_KEYS.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, .menu-screen, .book-screen')) return;
      if (this.state === 'table' || this.state === 'cardOnTable') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') return; // am Platz nur umsehen per Maus
        this.standUp();
      }
      if (this.state === 'armchair') this.leaveArmchair();
      if (this.state !== 'roaming' && this.state !== 'standing' && this.state !== 'leavingArmchair') return;
      e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  tap(x, y) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.state === 'armchair') {
      // großzügig: auch knapp neben dem Band zählt
      const book = this.room.poemBook;
      const at = book.getWorldPosition(new THREE.Vector3());
      const near = this.screenDistanceTo(at, x, y) < Math.min(window.innerWidth, window.innerHeight) * 0.12;
      if (near || this.raycaster.intersectObject(book, true).length) this.openBook();
      return;
    }
    if (this.state === 'table') {
      // großzügige Trefferfläche: auch knapp daneben zählt
      const hits = this.raycaster.intersectObject(this.envelope.root, true);
      const near = this.screenDistanceTo(this.envelope.root.position, x, y) < Math.min(window.innerWidth, window.innerHeight) * 0.18;
      if (hits.length || near) this.openEnvelope();
    } else if (this.state === 'cardOnTable') {
      const hits = this.raycaster.intersectObject(this.envelope.card, true);
      const near = this.screenDistanceTo(this.envelope.card.position, x, y) < Math.min(window.innerWidth, window.innerHeight) * 0.15;
      if (hits.length || near) this.reopenCard();
    } else if (this.state === 'roaming') {
      // Brief oder Karte angetippt → zurück an den Platz
      const letter = this.seatState === 'cardOnTable' ? this.envelope.card : this.envelope.root;
      if (this.raycaster.intersectObject(letter, true).length) { this.returnToSeat(); return; }
      // sonst: angetippten Boden (oder Fuß des angetippten Möbels) ansteuern; das Pianino lädt zum Spielen ein
      const hit = pickFloor(this.raycaster.ray.origin, this.raycaster.ray.direction);
      if (this.tappedObject(this.piano.group, hit)) { this.sitAtPiano(); return; }
      if (this.tappedObject(this.room.armchair, hit)) { this.sitInArmchair(); return; }
      if (hit) this.setWalkTarget(hit.x, hit.z);
    }
  }

  screenDistanceTo(world, x, y) {
    const p = world.clone().project(this.camera);
    if (p.z > 1) return Infinity;
    const sx = (p.x + 1) / 2 * window.innerWidth, sy = (1 - p.y) / 2 * window.innerHeight;
    return Math.hypot(sx - x, sy - y);
  }

  setupUI() {
    this.reader = createBookReader({ onClose: () => this.closeBook() });
    ui.read.addEventListener('click', () => this.openBook());
    // Vollbild: Android/Desktop über die Fullscreen-API (beim iPhone gibt es sie
    // nicht für Seiten – dort hilft nur „Zum Home-Bildschirm“, siehe Manifest)
    const root = document.documentElement;
    const fsSupported = !!(root.requestFullscreen || root.webkitRequestFullscreen) &&
      (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false);
    const fsActive = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
    const enterFs = () => {
      if (!fsSupported || fsActive()) return;
      try {
        const p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
        if (p && p.catch) p.catch(() => {});
      } catch { /* abgelehnt – egal */ }
    };
    const exitFs = () => {
      try {
        const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        if (p && p.catch) p.catch(() => {});
      } catch { /* egal */ }
    };
    if (fsSupported) {
      ui.fs.hidden = false;
      const sync = () => {
        ui.fs.setAttribute('aria-pressed', String(fsActive()));
        setTimeout(() => this.resize(), 120);
      };
      document.addEventListener('fullscreenchange', sync);
      document.addEventListener('webkitfullscreenchange', sync);
      ui.fs.addEventListener('click', () => (fsActive() ? exitFs() : enterFs()));
    }

    ui.enter.addEventListener('click', () => {
      sound.unlock();
      enterFs();
      this.enter();
    });
    ui.skip.addEventListener('click', () => {
      sound.unlock();
      this.skipped = true;
      show(ui.intro, false);
      this.state = 'menu-direct';
      this.menuSince = performance.now();
      openHtmlMenu('Zurück');
      show(ui.controls, true);
    });
    ui.closeMenu.addEventListener('click', () => {
      if (this.state === 'menu-direct') {
        show(ui.menu, false);
        ui.menu.setAttribute('aria-hidden', 'true');
        this.state = 'door';
        show(ui.intro, true);
        return;
      }
      this.closeMenu();
    });
    ui.walk.addEventListener('click', () => {
      if (this.state === 'roaming') this.returnToSeat();
      else if (this.state === 'piano') this.leavePiano();
      else if (this.state === 'armchair') this.leaveArmchair();
      else this.standUp();
    });
    ui.sound.addEventListener('click', () => {
      sound.unlock();
      const on = ui.sound.getAttribute('aria-pressed') !== 'true';
      ui.sound.setAttribute('aria-pressed', String(on));
      sound.setEnabled(on);
    });
    ui.music.addEventListener('click', () => {
      sound.unlock();
      const on = ui.music.getAttribute('aria-pressed') !== 'true';
      ui.music.setAttribute('aria-pressed', String(on));
      sound.setMusic(on);
      if (on && ui.sound.getAttribute('aria-pressed') !== 'true') {
        ui.sound.setAttribute('aria-pressed', 'true');
        sound.setEnabled(true);
      }
    });
  }

  // ---------------------------------------------------------------- Render-Schleife
  // Bei offener Menükarte (nach dem Aufklappen) liegt die Szene nur unscharf dahinter:
  // dann genügen ~15 Bilder/s, das schont Akku und Wärme
  menuThrottled(ts) {
    if (this.state === 'reading') return ts - this.bookSince > 1300;
    return (this.state === 'menu' || this.state === 'menu-direct') && ts - this.menuSince > 1300;
  }

  // Handys und Tablets: am Platz oder im Sessel bewegt sich kaum etwas, solange niemand den
  // Bildschirm berührt; dann reichen 30 Bilder/s und das Gerät bleibt kühler
  // (Übergänge mit Animationen sind dann längst vorbei).
  calmThrottled(ts) {
    if (this.state !== this.calmState) { this.calmState = this.state; this.calmSince = ts; }
    const calm = this.state === 'table' || this.state === 'cardOnTable' || this.state === 'armchair';
    // Ein Gerät, das knapp über 30 fps schafft, käme gedrosselt nur auf 20–25: dann ungebremst
    const fits = this.governor ? this.governor.fitsHalfRate : true;
    return this.mobile && calm && fits && !this.pointerHeld && ts - this.calmSince > 1500 && ts - this.lastInput > 1500;
  }

  frame(ts) {
    const menu = this.menuThrottled(ts);
    const throttled = menu || this.calmThrottled(ts);
    // halber Takt vom Governor (Handys und Tablets, die die volle Rate nicht sicher schaffen)
    const halved = !!this.governor?.halved;
    if (!this.pacer.tick(ts, menu ? 1000 / 15 : throttled || halved ? 1000 / 30 : 0)) return;
    this.governor?.setFrameBudget(this.pacer.interval / 1000);
    this.fpsMeter?.tick(ts, this);
    // Beim Wechsel zwischen gedrosselt und ungebremst kurz neu einschwingen lassen (kein Mischfenster)
    if (throttled !== !!this.wasThrottled) {
      this.wasThrottled = throttled;
      this.governor?.hold(1);
    }
    this.timer.update(ts);
    const rawDt = this.timer.getDelta();
    const dt = Math.min(rawDt, this.maxDt || (throttled ? 0.1 : 0.05));
    const t = this.timer.getElapsed();
    shaderTime.value = t;
    updateTweens(dt);
    for (const u of this.updaters) u(dt, t);
    this.updateBakedLight(!this.settings().extraLights);
    this.updateFireShadow(t);
    this.envelope.update(dt);

    // Umsehen: weich gedämpft
    this.look.yaw = damp(this.look.yaw, this.look.tYaw, 6, dt);
    this.look.pitch = damp(this.look.pitch, this.look.tPitch, 6, dt);
    if (this.state === 'door') {
      // leichtes Atmen vor der Tür
      this.look.yaw = Math.sin(t * 0.21) * 0.025;
      this.look.pitch = Math.sin(t * 0.17) * 0.012;
    }
    if (this.state === 'table' || this.state === 'cardOnTable') {
      this.cam.pos.copy(this.base.pos);
      this.cam.yaw = this.base.yaw;
      this.cam.pitch = this.base.pitch + Math.sin(t * 0.5) * 0.004;
    } else if (this.state === 'piano') {
      this.cam.pos.copy(this.pianoPose.pos);
      this.cam.yaw = this.pianoPose.yaw;
      this.cam.pitch = this.pianoPose.pitch + Math.sin(t * 0.5) * 0.003;
    } else if (this.state === 'armchair' || this.state === 'toBook' || this.state === 'reading' || this.state === 'closingBook') {
      this.cam.pos.copy(this.chairPose.pos);
      this.cam.yaw = this.chairPose.yaw;
      this.cam.pitch = this.chairPose.pitch + Math.sin(t * 0.4) * 0.004;
    } else if (this.state === 'roaming') {
      this.updateRoam(dt, t);
    }
    this.syncWalkButton();
    this.applyCamera();
    this.watchWindow(dt);
    if (import.meta.env.DEV && this.debugCam) {
      this.camera.position.fromArray(this.debugCam.pos);
      this.camera.lookAt(...this.debugCam.target);
    }

    if (this.state === 'table') {
      this.envGlow.material.opacity = 0.16 + Math.sin(t * 2.0) * 0.06;
    }

    // Feuer-Lautstärke nach Entfernung
    if (!this.lastMix || t - this.lastMix > 0.1) {
      this.lastMix = t;
      const fpos = new THREE.Vector3(0, 0.5, FIREPLACE.z + 0.4);
      sound.setFireMix(this.camera.position.distanceTo(fpos), this.roomK);
    }

    this.updateHeatHaze();
    sound.setListener(this.camera);
    this.composer.render(dt);
    // Gedrosselte Bilder (Ruhe am Platz) prüfen nur, ob der halbe Takt hält
    if (this.governor && !this.qualityLocked && !menu) {
      const next = this.governor.sample(rawDt, throttled);
      if (next) this.applyTier(next);
    }
  }

  // Der erste längere Blick aus dem Fenster schickt den Rentierschlitten über den Himmel (einmal)
  watchWindow(dt) {
    if (this.sleighFlown || (this.state !== 'roaming' && this.state !== 'table')) return;
    const p = (this.winNdc ||= new THREE.Vector3()).copy(this.room.windowCenter).project(this.camera);
    const inView = p.z < 1 && Math.abs(p.x) < 0.55 && Math.abs(p.y) < 0.7;
    this.windowGaze = inView ? (this.windowGaze || 0) + dt : 0;
    if (this.windowGaze > 0.8) {
      this.sleighFlown = true;
      const crossing = this.room.flySleigh(this.camera.position);
      sound.sleighBells(this.room.windowCenter, Math.min(crossing + 4, 45));
    }
  }

  // Bildbereich über dem Feuer für das Hitzeflimmern im Finish-Shader
  updateHeatHaze() {
    const u = this.finish.uniforms;
    if (!this.hazePts) {
      const z = FIREPLACE.z + 0.4;
      this.hazePts = [[-0.45, 0.3], [0.45, 0.3], [-0.45, 1.05], [0.45, 1.05]].map(([x, y]) => new THREE.Vector3(x, y, z));
      this.hazeTmp = new THREE.Vector3();
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of this.hazePts) {
      const v = this.hazeTmp.copy(p).project(this.camera);
      if (v.z > 1) { u.uHaze.value = 0; return; } // hinter der Kamera
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const onScreen = this.settings().haze && x1 > -1.2 && x0 < 1.2 && y1 > -1.2 && y0 < 1.2;
    u.uHaze.value = onScreen ? Math.min(1, (this.roomK ?? 1) * 1.5) : 0;
    u.uHazeRect.value.set(x0 * 0.5 + 0.5, y0 * 0.5 + 0.5, x1 * 0.5 + 0.5, y1 * 0.5 + 0.5);
  }

  // Flackernder Feuerschatten: Licht wandert leicht, Schattenkarte ca. 20×/s erneuert
  updateFireShadow(t) {
    if (!this.shadowFlicker) return;
    if (++this.shadowFrame % 3) return;
    const p = this.fireLightBase;
    this.fireLight.position.set(
      p.x + Math.sin(t * 2.1) * 0.05 + Math.sin(t * 7.3) * 0.015,
      p.y + Math.sin(t * 3.7 + 1.0) * 0.03,
      p.z,
    );
    this.renderer.shadowMap.needsUpdate = true;
  }
}

// Was der Browser über das Gerät verrät, für die Startstufe
function deviceInfo(renderer) {
  const nav = navigator;
  const mobile = /Android|iPhone|iPad|iPod|Mobi/i.test(nav.userAgent) || (nav.maxTouchPoints > 1 && /Mac/.test(nav.platform));
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch { /* unbekannt */ }
  return { mobile, memory: nav.deviceMemory, cores: nav.hardwareConcurrency, gpu };
}

// Anzeige für ?fps: gerenderte Bilder/s, mittlere und längste Bildzeit, Stufe und Auflösung
function createFpsMeter(gpu) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:9999;pointer-events:none;padding:4px 7px;'
    + 'font:11px/1.35 ui-monospace,monospace;color:#ffe9c0;background:rgba(0,0,0,.6);border-radius:4px;white-space:pre';
  document.body.appendChild(el);
  let last = null, start = 0, frames = 0, worst = 0;
  return {
    tick(ts, app) {
      if (last !== null) worst = Math.max(worst, ts - last);
      else start = ts;
      last = ts;
      frames++;
      if (ts - start < 500) return;
      const span = ts - start;
      const size = app.renderer.getDrawingBufferSize(new THREE.Vector2());
      const fps = ((frames - 1) * 1000) / span;
      el.textContent = `${fps.toFixed(0)} fps  Ø ${(span / (frames - 1)).toFixed(1)} ms  max ${worst.toFixed(0)} ms\n`
        + `${app.tier}${app.governor ? '' : ' (fest)'}  ×${app.pixelRatio}  ${size.x}×${size.y}`
        + `${app.governor?.lean ? '  sparsam' : ''}${app.wasThrottled ? '  gedrosselt' : app.governor?.halved ? '  halber Takt' : ''}\n${gpu}`;
      start = ts; frames = 1; worst = 0;
    },
  };
}

// kürzeste Winkeldifferenz von a nach b
function angleDiff(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

function openHtmlMenu(closeLabel = 'Zurück an den Tisch') {
  ui.closeMenu.textContent = closeLabel;
  ui.menu.scrollTop = 0;
  ui.menu.setAttribute('aria-hidden', 'false');
  show(ui.menu, true);
}

boot().catch((err) => {
  console.error(err);
  document.body.classList.add('no-webgl');
  show(ui.loader, false);
  openHtmlMenu();
});
