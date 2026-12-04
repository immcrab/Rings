// Boot, loop and wiring.
import { DEFAULTS, PRESETS } from './config.js';
import { TABS } from './schema.js';
import { Arena, clamp } from './sim.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';
import { createUI } from './ui.js';
import { loadSettings, saveSettings, encodeShare, getBest, setBest, formatTime } from './store.js';

const S = loadSettings();
const canvas = document.getElementById('stage');
const arena = new Arena(S);
const renderer = new Renderer(canvas);
const audio = new AudioEngine(S);

const els = {
  rings: document.getElementById('stat-rings'),
  time: document.getElementById('stat-time'),
  best: document.getElementById('stat-best'),
  pace: document.getElementById('stat-pace'),
  progress: document.getElementById('progress'),
  pause: document.getElementById('btn-pause'),
  mute: document.getElementById('btn-mute'),
  victory: document.getElementById('victory'),
  soundPrompt: document.getElementById('sound-prompt'),
};

const VISUAL_KEYS = new Set([
  'bg1', 'bg2', 'ringColor', 'ringColor2', 'accent', 'ballColor', 'trailColor', 'gradientRings',
  'rainbow', 'hueSpeed', 'bgStyle', 'ringStyle', 'glow', 'vignette', 'starDensity', 'showCenterCount',
  'trailStyle', 'trailLength', 'particles', 'particleAmount', 'ripples', 'shake', 'ringThickness',
  'fadeCleared',
]);
const SOUND_KEYS = new Set(['sound', 'master', 'sfxVolume', 'escapeVolume', 'kit', 'scale', 'root', 'ambient', 'ambientVolume', 'reverb', 'uiSounds']);

let paused = false;
let elapsed = 0;
let victoryOpen = false;
let autoPaused = false;
let lastHud = 0;
let last = performance.now();

const ui = createUI({
  S,
  presets: PRESETS,
  tabs: TABS,
  onChange(key, value, commit) {
    S[key] = value;
    if (VISUAL_KEYS.has(key) && S.preset !== 'custom') {
      S.preset = 'custom';
      ui.syncPresetLabel();
    }
    applyTheme();
    if (SOUND_KEYS.has(key)) audio.apply();
    if (key === 'ambient' || key === 'sound' || key === 'root') refreshAmbient();
    if (commit) {
      if (key === 'target' || key === 'spacing') {
        arena.sync();
        resetRun(false);
        syncBallLimit();
        ui.syncField(key);
        ui.toast(key === 'target' ? S.target.toLocaleString() + ' rings to crack' : 'Arena rebuilt');
      } else if (key === 'ballSize') {
        arena.sync();
      } else if (key === 'sound') {
        syncSoundUI();
        if (S.sound) audio.unlock();
      }
      if (key === 'camera' || key === 'zoom') renderer.cam.ready = false;
      // The address bar may still hold an old share snapshot. Once the user
      // edits anything, that snapshot is stale and must not win a reload.
      if (location.hash.startsWith('#s=')) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      saveSettings(S);
    }
  },
  onPreset(id) {
    applyPreset(id);
  },
  onAction(action) {
    handleAction(action);
  },
  onOpenChange(open) {
    if (open) {
      if (pauseForPanel()) ui.toast('Paused while you tune');
    } else if (autoPaused) {
      autoPaused = false;
      if (!victoryOpen) setPaused(false);
    }
  },
});

/* theme */
function applyTheme() {
  const hex = /^#[0-9a-f]{6}$/i.test(S.accent) ? S.accent : '#7cf7ff';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const root = document.documentElement.style;
  root.setProperty('--accent', hex);
  root.setProperty('--accent-soft', 'rgba(' + r + ',' + g + ',' + b + ',0.16)');
  const bg = /^#[0-9a-f]{6}$/i.test(S.bg1) ? S.bg1 : '#05060f';
  const br = parseInt(bg.slice(1, 3), 16);
  const bgG = parseInt(bg.slice(3, 5), 16);
  const bb = parseInt(bg.slice(5, 7), 16);
  const L = (0.2126 * br + 0.7152 * bgG + 0.0722 * bb) / 255;
  document.body.classList.toggle('theme-light', L > 0.55);
}

/* presets */
function applyPreset(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  for (const key of Object.keys(p.patch)) {
    if (key in DEFAULTS) S[key] = p.patch[key];
  }
  S.preset = id;
  ui.syncAll();
  applyTheme();
  audio.apply();
  saveSettings(S);
  audio.click();
  ui.toast(p.name);
}

function stepPreset(dir) {
  const i = PRESETS.findIndex((p) => p.id === S.preset);
  const next = ((i < 0 ? 0 : i) + dir + PRESETS.length) % PRESETS.length;
  applyPreset(PRESETS[next].id);
}

function hslHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 100) / 100;
  l = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return '#' + rgb.map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

function randomize() {
  const h = Math.random() * 360;
  const h2 = h + 60 + Math.random() * 140;
  S.ringColor = hslHex(h, 88, 62);
  S.ringColor2 = hslHex(h2, 90, 64);
  S.accent = hslHex(h2 + 24, 96, 76);
  S.trailColor = S.ringColor2;
  S.ballColor = '#ffffff';
  S.bg1 = hslHex(h, 42, 4.5);
  S.bg2 = hslHex(h2, 52, 10);
  const bgs = ['stars', 'gradient', 'void', 'grid', 'rings', 'scanlines'];
  const ringStyles = ['neon', 'solid', 'dashed', 'dotted', 'double'];
  const trails = ['ribbon', 'line', 'comet', 'ribbon'];
  S.bgStyle = bgs[Math.floor(Math.random() * bgs.length)];
  S.ringStyle = ringStyles[Math.floor(Math.random() * ringStyles.length)];
  S.trailStyle = trails[Math.floor(Math.random() * trails.length)];
  S.glow = 0.35 + Math.random() * 0.95;
  S.vignette = 0.32 + Math.random() * 0.4;
  S.ringThickness = 0.14 + Math.random() * 0.3;
  S.rainbow = Math.random() < 0.15;
  S.hueSpeed = 0.35;
  S.starDensity = 0.35 + Math.random() * 0.65;
  S.trailLength = 30 + Math.random() * 40;
  S.preset = 'custom';
  ui.syncAll();
  applyTheme();
  saveSettings(S);
  audio.click();
  ui.toast('Rolled a fresh look');
}

/* run control */
function resetRun(announce) {
  arena.reset();
  autoPaused = false;
  elapsed = 0;
  hideVictory();
  renderer.trail.length = 0;
  renderer.parts.length = 0;
  renderer.ripples.length = 0;
  renderer.cam.ready = false;
  renderer.lastCount = -1;
  renderer.countPop = 0;
  renderer.shake = 0;
  setPaused(false);
  pauseForPanel();
  refreshBest();
  updateHud(true);
  if (announce) {
    ui.toast('Fresh arena — ' + arena.target.toLocaleString() + ' rings');
    audio.escape(0);
  }
}

function refreshBest() {
  const best = getBest(arena.target);
  els.best.textContent = best ? formatTime(best) : '—';
}

function syncBallLimit() {
  // The physics has to fit the ball between two rings; make the slider say so.
  const max = Math.max(5, Math.min(36, Math.floor(arena.spacing * 0.4)));
  ui.setRangeMax('ballSize', max);
  arena.sync();
}

function refreshAmbient() {
  if (!audio.ready) return;
  if (S.sound && S.ambient) {
    audio.stopAmbient();
    audio.startAmbient();
  } else {
    audio.stopAmbient();
  }
}

function pauseForPanel() {
  // Invariant: while the settings drawer is open, the run clock is stopped.
  if (paused || victoryOpen || arena.finished || !ui.isOpen()) return false;
  autoPaused = true;
  setPaused(true);
  return true;
}

function setPaused(v) {
  paused = v;
  els.pause.querySelector('.ico-pause').classList.toggle('hidden', v);
  els.pause.querySelector('.ico-play').classList.toggle('hidden', !v);
  els.pause.setAttribute('aria-label', v ? 'Resume' : 'Pause');
  els.pause.classList.toggle('accent', v);
}

function togglePause() {
  setPaused(!paused);
  audio.click();
}

function syncSoundUI() {
  els.mute.querySelector('.ico-sound').classList.toggle('hidden', !S.sound);
  els.mute.querySelector('.ico-muted').classList.toggle('hidden', S.sound);
  els.mute.setAttribute('aria-label', S.sound ? 'Mute' : 'Unmute');
}

function toggleMute() {
  S.sound = !S.sound;
  if (S.sound) {
    audio.unlock();
    audio.apply();
    audio.click();
  } else {
    audio.apply();
  }
  refreshAmbient();
  syncSoundUI();
  ui.syncField('sound');
  saveSettings(S);
}

function updateHud(force) {
  els.rings.innerHTML = arena.level.toLocaleString() + '<em>/' + arena.target.toLocaleString() + '</em>';
  els.time.textContent = formatTime(elapsed);
  const pace = elapsed > 0.5 ? arena.level / elapsed : 0;
  els.pace.textContent = pace.toFixed(1) + '/s';
  els.progress.style.width = clamp((arena.level / arena.target) * 100, 0, 100) + '%';
  if (force) refreshBest();
}

/* events */
function pumpEvents() {
  if (!arena.events.length) return;
  const events = arena.events.splice(0, arena.events.length);
  renderer.onEvents(events, S, arena);
  for (const e of events) {
    if (e.type === 'bounce') audio.bounce(e.impact, e.level, e.angle);
    else if (e.type === 'escape') {
      audio.escape(e.level);
      if (e.level > 0 && e.level % 25 === 0) ui.toast(e.level + ' rings down');
    } else if (e.type === 'milestone') audio.milestone(e.level);
    else if (e.type === 'win') onWin();
    else if (e.type === 'extended') refreshBest();
  }
}

function setShellInert(on) {
  for (const sel of ['#stage', '.hud', '.hints', '#sound-prompt']) {
    const node = document.querySelector(sel);
    if (node) node.inert = on;
  }
  if (on) ui.setOpen(false);
}

function onWin() {
  victoryOpen = true;
  const previous = getBest(arena.target);
  const record = setBest(arena.target, elapsed);
  audio.win();
  const target = arena.target;
  document.getElementById('win-rings').textContent = target.toLocaleString();
  document.getElementById('win-time').textContent = formatTime(elapsed);
  document.getElementById('win-best').textContent = formatTime(record ? elapsed : previous || elapsed);
  document.getElementById('win-pace').textContent = (target / Math.max(elapsed, 0.5)).toFixed(1) + '/s';
  document.getElementById('win-eyebrow').textContent = record ? 'New personal best' : 'Arena cleared';
  document.getElementById('win-sub').textContent = record
    ? 'That is your fastest run at ' + target.toLocaleString() + ' rings.'
    : 'The ball found every gap. Can it go faster?';
  document.getElementById('win-more').classList.toggle('hidden', target >= 1000);
  els.victory.classList.remove('hidden');
  els.victory.inert = false;
  els.victory.setAttribute('aria-hidden', 'false');
  setShellInert(true);
  els.victory.focus({ preventScroll: true });
  refreshBest();
}

function closeVictory() {
  hideVictory();
}

function hideVictory() {
  victoryOpen = false;
  setShellInert(false);
  // Move focus out of the dialog before hiding it from assistive tech.
  if (els.victory.contains(document.activeElement)) {
    document.getElementById('btn-settings').focus({ preventScroll: true });
  }
  els.victory.classList.add('hidden');
  els.victory.inert = true;
  els.victory.setAttribute('aria-hidden', 'true');
}

/* actions */
function handleAction(action) {
  if (action === 'randomize') randomize();
  else if (action === 'share') shareLink();
  else if (action === 'save') saveShot();
  else if (action === 'restart') {
    initAudio();
    ui.setOpen(false);
    resetRun(true);
  } else if (action === 'preview') {
    initAudio();
    audio.preview();
  } else if (action === 'panel' || action === 'tab') {
    initAudio();
    audio.click();
  } else if (action === 'closePanel') audio.click();
}

async function shareLink() {
  const code = encodeShare(S);
  const url = location.origin + location.pathname + '#s=' + code;
  try {
    history.replaceState(null, '', '#s=' + code);
  } catch (err) {
    /* ignore */
  }
  try {
    await navigator.clipboard.writeText(url);
    ui.toast('Copied — this link carries your settings');
  } catch (err) {
    ui.toast('Your settings are now in the address bar');
  }
  audio.click();
}

function saveShot() {
  const ok = renderer.snapshot();
  ui.toast(ok ? 'Snapshot saved' : 'Snapshot failed');
  audio.click();
}

function initAudio() {
  els.soundPrompt.classList.add('hidden');
  audio.unlock();
  if (S.sound && S.ambient) audio.startAmbient();
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  } else if (document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
}

/* loop */
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused && !document.hidden) {
    arena.update(dt * clamp(S.timeScale, 0.05, 4));
    if (!arena.finished) elapsed += dt;
    pumpEvents();
  }
  renderer.draw(arena, S, dt, now / 1000);
  if (now - lastHud > 90) {
    updateHud(false);
    lastHud = now;
  }
  requestAnimationFrame(frame);
}

/* input */
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  // Tapping the arena dismisses the drawer and resumes an auto-pause.
  if (ui.isOpen()) ui.setOpen(false);
  if (paused || victoryOpen || arena.finished) return;
  const rect = canvas.getBoundingClientRect();
  const wx = (e.clientX - rect.left - renderer.cam.cx) / renderer.cam.scale;
  const wy = (e.clientY - rect.top - renderer.cam.cy) / renderer.cam.scale;
  arena.nudge(wx, wy);
});

els.soundPrompt.addEventListener('click', (e) => {
  e.stopPropagation();
  initAudio();
  audio.click();
});

window.addEventListener('pointerdown', () => initAudio(), { once: true });
window.addEventListener('keydown', (e) => {
  const target = e.target || document.body;
  const tag = (target.tagName || '').toLowerCase();
  const key = e.key.toLowerCase();
  // Escape must work even when a slider or select inside the drawer has focus.
  if (key === 'escape') {
    if (victoryOpen) closeVictory();
    else if (ui.isOpen()) {
      ui.setOpen(false);
      document.getElementById('btn-settings').focus({ preventScroll: true });
    }
    return;
  }
  // The victory dialog owns the keyboard.
  if (victoryOpen) return;
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  // A focused button/link owns Space and Enter — never steal them for pause.
  const focusedControl = target !== document.body && /^(button|a|summary)$/i.test(target.tagName || '');
  if ((e.code === 'Space' || key === ' ') && focusedControl) return;
  if (e.code === 'Space' || key === ' ') {
    e.preventDefault();
    initAudio();
    togglePause();
  } else if (key === 'r') resetRun(true);
  else if (key === 'h') document.body.classList.toggle('hide-ui');
  else if (key === 'f') toggleFullscreen();
  else if (key === 's') saveShot();
  else if (key === 'm') {
    initAudio();
    toggleMute();
  } else if (key === 'p') {
    initAudio();
    ui.setOpen(!ui.isOpen());
    audio.click();
  } else if (/^[1-9]$/.test(key)) {
    const p = PRESETS[Number(key) - 1];
    if (p) applyPreset(p.id);
  } else if (key === '[' || key === ']') {
    stepPreset(key === ']' ? 1 : -1);
  }
});

els.pause.addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', () => {
  initAudio();
  resetRun(true);
});
els.mute.addEventListener('click', () => {
  initAudio();
  toggleMute();
});
document.getElementById('btn-full').addEventListener('click', toggleFullscreen);
document.getElementById('btn-shot').addEventListener('click', saveShot);

document.getElementById('win-restart').addEventListener('click', () => {
  closeVictory();
  resetRun(true);
});
document.getElementById('win-more').addEventListener('click', () => {
  const room = Math.max(0, 1000 - arena.target);
  if (room <= 0) {
    closeVictory();
    return;
  }
  const added = Math.min(250, room);
  S.target = arena.extend(added);
  closeVictory();
  ui.syncField('target');
  refreshBest();
  saveSettings(S);
  ui.toast('Added ' + added + ' rings — keep it alive');
  audio.milestone(arena.level);
});
document.getElementById('win-settings').addEventListener('click', () => {
  closeVictory();
  ui.setOpen(true);
  ui.setTab('rings');
  audio.click();
});

window.addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  last = performance.now();
});

/* boot */
applyTheme();
// Start on the arena, not the sidebar: the run is live from the first frame.
ui.setOpen(false);
hideVictory();
setPaused(false);
pauseForPanel();
syncSoundUI();
syncBallLimit();
refreshBest();
updateHud(true);
S.preset = PRESETS.some((p) => p.id === S.preset) ? S.preset : 'custom';
ui.syncPresetLabel();
// The inline guard in index.html shows its message if this never lands.
document.documentElement.dataset.booted = '1';
requestAnimationFrame(frame);
