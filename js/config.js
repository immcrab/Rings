// Ring Escape — settings model, presets and panel schema.

export const DEFAULTS = {
  preset: 'aurora',

  // palette
  bg1: '#05060f',
  bg2: '#120b28',
  ringColor: '#ff3f8b',
  ringColor2: '#38e8ff',
  accent: '#7cf7ff',
  ballColor: '#ffffff',
  trailColor: '#5ff0ff',
  gradientRings: true,
  rainbow: false,
  hueSpeed: 0.35,

  // stage
  bgStyle: 'stars',
  ringStyle: 'neon',
  glow: 0.95,
  vignette: 0.55,
  starDensity: 0.6,
  showCenterCount: true,

  // effects
  trailStyle: 'ribbon',
  trailLength: 46,
  particles: true,
  particleAmount: 0.7,
  ripples: true,
  shake: 0.35,

  // rings
  target: 50,
  spacing: 58,
  ringThickness: 0.3,
  gapSize: 46,
  gapAim: 'follow',
  spin: 0.16,
  wobble: 0.25,
  fadeCleared: true,

  // ball physics
  ballSpeed: 540,
  ballSize: 16,
  bounce: 0.98,
  drag: 0.05,
  gravity: 0,
  minSpeed: 320,
  seeker: 0.2,

  // camera / time
  timeScale: 1,
  camera: 'follow',
  zoom: 1,
  cameraSmooth: 0.45,

  // sound
  sound: true,
  master: 0.65,
  sfxVolume: 0.8,
  escapeVolume: 0.75,
  kit: 'chime',
  scale: 'pentatonicMinor',
  root: 'A',
  ambient: true,
  ambientVolume: 0.3,
  reverb: 0.35,
  uiSounds: true,
};

// Every preset starts from the same complete look, so switching never leaves
// a stray colour or style behind from the previous theme.
const LOOK_BASE = {
  ballColor: '#ffffff',
  bgStyle: 'stars',
  ringStyle: 'neon',
  glow: 0.95,
  vignette: 0.55,
  starDensity: 0.6,
  gradientRings: true,
  rainbow: false,
  hueSpeed: 0.35,
  trailStyle: 'ribbon',
  trailLength: 46,
  ringThickness: 0.3,
  particles: true,
  particleAmount: 0.7,
  ripples: true,
  shake: 0.35,
  showCenterCount: true,
  fadeCleared: true,
  kit: 'chime',
  scale: 'pentatonicMinor',
};

const P = (id, name, ringColor, ringColor2, accent, bg1, bg2, extra = {}) => ({
  id,
  name,
  patch: {
    ...LOOK_BASE,
    ringColor,
    ringColor2,
    accent,
    bg1,
    bg2,
    trailColor: ringColor2,
    ...extra,
  },
});

export const PRESETS = [
  P('aurora', 'Aurora', '#ff3f8b', '#38e8ff', '#7cf7ff', '#05060f', '#120b28', {
    bgStyle: 'stars', ringStyle: 'neon', glow: 0.95, trailStyle: 'ribbon',
    gradientRings: true, rainbow: false, vignette: 0.55, kit: 'chime', scale: 'pentatonicMinor',
  }),
  P('arcade', 'Arcade', '#ff6a1f', '#d3ff2e', '#d3ff2e', '#050505', '#0b0b0b', {
    bgStyle: 'void', ringStyle: 'solid', glow: 0.12, trailStyle: 'line', ringThickness: 0.46,
    gradientRings: true, vignette: 0.35, kit: 'retro', scale: 'major', trailColor: '#ffb02e',
  }),
  P('vaporwave', 'Vaporwave', '#ff41c8', '#7a5cff', '#56f2ff', '#14082b', '#2b0b4d', {
    bgStyle: 'gradient', ringStyle: 'neon', glow: 1.2, trailStyle: 'ribbon',
    kit: 'glass', scale: 'lydian', vignette: 0.5,
  }),
  P('matrix', 'Matrix', '#35ff8a', '#0ac96a', '#7dffb0', '#020a05', '#04160a', {
    bgStyle: 'grid', ringStyle: 'solid', glow: 0.5, trailStyle: 'line',
    kit: 'glass', scale: 'minor', vignette: 0.6, particleAmount: 1,
  }),
  P('sunset', 'Sunset', '#ff9d5c', '#ff4f8b', '#ffcf8a', '#150b24', '#3a1030', {
    bgStyle: 'stars', ringStyle: 'neon', glow: 0.9, trailStyle: 'ribbon',
    kit: 'marimba', scale: 'pentatonicMajor', vignette: 0.5,
  }),
  P('ice', 'Ice', '#6fd8ff', '#d8fbff', '#9ef0ff', '#030916', '#072036', {
    bgStyle: 'gradient', ringStyle: 'neon', glow: 0.8, trailStyle: 'ribbon',
    kit: 'glass', scale: 'major', vignette: 0.5,
  }),
  P('candy', 'Candy', '#ff5c92', '#7a5cff', '#ff3d7f', '#fff4fa', '#ffe3f2', {
    bgStyle: 'rings', ringStyle: 'solid', glow: 0.4, trailStyle: 'line', vignette: 0.1,
    ballColor: '#241733', trailColor: '#7a5cff', kit: 'marimba', scale: 'pentatonicMajor',
    ringThickness: 0.28,
  }),
  P('gold', 'Gold', '#ffcf5c', '#ff9d2e', '#ffe9a3', '#0a0700', '#1c1200', {
    bgStyle: 'void', ringStyle: 'double', glow: 0.85, trailStyle: 'ribbon',
    ringThickness: 0.2, kit: 'chime', scale: 'major', vignette: 0.6,
  }),
  P('terminal', 'Terminal', '#7dff9a', '#1fe06f', '#a8ffb9', '#050a07', '#08140c', {
    bgStyle: 'scanlines', ringStyle: 'dotted', glow: 0.45, trailStyle: 'line',
    ringThickness: 0.16, kit: 'retro', scale: 'chromatic', vignette: 0.55,
  }),
  P('cosmic', 'Cosmic', '#8f7bff', '#ff5cc8', '#b9a8ff', '#04041a', '#170a3a', {
    bgStyle: 'stars', ringStyle: 'neon', glow: 1.35, trailStyle: 'comet',
    starDensity: 1, kit: 'glass', scale: 'lydian', vignette: 0.65,
  }),
  P('mono', 'Mono', '#ffffff', '#8c8c94', '#ffffff', '#0b0b0b', '#141414', {
    bgStyle: 'void', ringStyle: 'solid', glow: 0.2, trailStyle: 'line',
    ringThickness: 0.14, kit: 'deep', scale: 'minor', vignette: 0.5,
  }),
  P('lava', 'Lava', '#ff5a1f', '#ffd24a', '#ffb066', '#0d0402', '#240a03', {
    bgStyle: 'rings', ringStyle: 'neon', glow: 1.25, trailStyle: 'ribbon',
    kit: 'deep', scale: 'blues', shake: 0.55, vignette: 0.62,
  }),
  P('rainbow', 'Rainbow', '#ff3f8b', '#38e8ff', '#ffffff', '#05050a', '#0b0716', {
    bgStyle: 'stars', ringStyle: 'neon', glow: 1.1, trailStyle: 'ribbon',
    rainbow: true, hueSpeed: 0.5, kit: 'chime', scale: 'pentatonicMinor', vignette: 0.55,
  }),
  P('blueprint', 'Blueprint', '#9edcff', '#4aa8e0', '#cdefff', '#041427', '#062038', {
    bgStyle: 'grid', ringStyle: 'dashed', glow: 0.35, trailStyle: 'line',
    ringThickness: 0.11, kit: 'marimba', scale: 'major', vignette: 0.45,
  }),
];
