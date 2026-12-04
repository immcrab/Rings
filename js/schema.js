// Panel schema. Each field drives a generated control in the settings drawer.

const S = (value, label) => ({ value, label });

export const TABS = [
  {
    id: 'look',
    label: 'Look',
    groups: [
      {
        title: 'Palette',
        fields: [
          { key: 'ringColor', type: 'color', label: 'Inner rings' },
          { key: 'ringColor2', type: 'color', label: 'Outer rings' },
          { key: 'ballColor', type: 'color', label: 'Ball' },
          { key: 'trailColor', type: 'color', label: 'Trail' },
          { key: 'bg1', type: 'color', label: 'Background' },
          { key: 'bg2', type: 'color', label: 'Haze' },
          { key: 'accent', type: 'color', label: 'Interface' },
          { key: 'gradientRings', type: 'toggle', label: 'Blend ring colors' },
          { key: 'rainbow', type: 'toggle', label: 'Rainbow rings' },
          { key: 'hueSpeed', type: 'range', label: 'Hue drift', min: 0, max: 1, step: 0.01, when: (s) => s.rainbow },
        ],
      },
      {
        title: 'Stage',
        fields: [
          {
            key: 'bgStyle',
            type: 'select',
            label: 'Backdrop',
            options: [
              S('stars', 'Starfield'), S('gradient', 'Soft gradient'), S('void', 'Flat void'),
              S('grid', 'Dot grid'), S('scanlines', 'CRT scanlines'), S('rings', 'Ghost rings'),
            ],
          },
          {
            key: 'ringStyle',
            type: 'select',
            label: 'Ring style',
            options: [
              S('neon', 'Neon'), S('solid', 'Solid'), S('dashed', 'Dashed'),
              S('dotted', 'Dotted'), S('double', 'Double'),
            ],
          },
          { key: 'starDensity', type: 'range', label: 'Star density', min: 0, max: 1, step: 0.01, when: (s) => s.bgStyle === 'stars' },
          { key: 'glow', type: 'range', label: 'Glow', min: 0, max: 2, step: 0.05, fmt: 'x' },
          { key: 'vignette', type: 'range', label: 'Vignette', min: 0, max: 1, step: 0.01, fmt: 'pct' },
          { key: 'showCenterCount', type: 'toggle', label: 'Giant center counter' },
        ],
      },
      {
        title: 'Effects',
        fields: [
          {
            key: 'trailStyle',
            type: 'select',
            label: 'Trail',
            options: [S('ribbon', 'Ribbon'), S('line', 'Thin line'), S('comet', 'Comet dots'), S('off', 'Off')],
          },
          { key: 'trailLength', type: 'range', label: 'Trail length', min: 0, max: 90, step: 1, when: (s) => s.trailStyle !== 'off' },
          { key: 'particles', type: 'toggle', label: 'Impact sparks' },
          { key: 'particleAmount', type: 'range', label: 'Spark intensity', min: 0, max: 1.5, step: 0.05, fmt: 'x', when: (s) => s.particles },
          { key: 'ripples', type: 'toggle', label: 'Shockwaves' },
          { key: 'shake', type: 'range', label: 'Screen shake', min: 0, max: 1, step: 0.01, fmt: 'pct' },
        ],
      },
    ],
  },
  {
    id: 'rings',
    label: 'Rings',
    groups: [
      {
        title: 'Challenge',
        fields: [
          { key: 'target', type: 'range', label: 'Rings to escape', min: 10, max: 1000, step: 5, chips: [25, 100, 300, 1000] },
          { key: 'fadeCleared', type: 'toggle', label: 'Dim cleared rings' },
          { type: 'button', label: 'Run it again', action: 'restart', icon: '↺' },
        ],
      },
      {
        title: 'Walls',
        fields: [
          { key: 'spacing', type: 'range', label: 'Ring spacing', min: 26, max: 140, step: 1, fmt: 'px' },
          { key: 'ringThickness', type: 'range', label: 'Wall thickness', min: 0.06, max: 0.9, step: 0.01, fmt: 'pct' },
          { key: 'gapSize', type: 'range', label: 'Gap size', min: 8, max: 170, step: 1, fmt: 'deg' },
        ],
      },
      {
        title: 'Movement',
        fields: [
          {
            key: 'gapAim',
            type: 'select',
            label: 'Gap placement',
            options: [S('follow', 'Hunts the ball'), S('aligned', 'All aligned'), S('spiral', 'Spiral'), S('random', 'Random')],
          },
          { key: 'spin', type: 'range', label: 'Ring spin', min: -2, max: 2, step: 0.01, fmt: 'x' },
          { key: 'wobble', type: 'range', label: 'Wobble', min: 0, max: 1.5, step: 0.01 },
        ],
      },
    ],
  },
  {
    id: 'motion',
    label: 'Motion',
    groups: [
      {
        title: 'Ball physics',
        fields: [
          { key: 'ballSpeed', type: 'range', label: 'Launch speed', min: 120, max: 1400, step: 10, fmt: 'px' },
          { key: 'ballSize', type: 'range', label: 'Ball size', min: 5, max: 36, step: 1, fmt: 'px' },
          { key: 'bounce', type: 'range', label: 'Bounciness', min: 0.4, max: 1.15, step: 0.01, fmt: 'pct' },
          { key: 'drag', type: 'range', label: 'Air drag', min: 0, max: 1.2, step: 0.01 },
          { key: 'gravity', type: 'range', label: 'Gravity', min: -900, max: 900, step: 10 },
          { key: 'minSpeed', type: 'range', label: 'Minimum speed', min: 0, max: 1200, step: 10, fmt: 'px' },
          { key: 'seeker', type: 'range', label: 'Gap magnet', min: 0, max: 1.5, step: 0.01 },
        ],
      },
      {
        title: 'Time',
        fields: [
          { key: 'timeScale', type: 'range', label: 'Simulation speed', min: 0.1, max: 4, step: 0.05, fmt: 'x' },
        ],
      },
      {
        title: 'Camera',
        fields: [
          {
            key: 'camera',
            type: 'select',
            label: 'Framing',
            options: [S('follow', 'Follow the ball'), S('wide', 'Whole arena')],
          },
          { key: 'zoom', type: 'range', label: 'Zoom', min: 0.5, max: 1.8, step: 0.01, fmt: 'x' },
          { key: 'cameraSmooth', type: 'range', label: 'Camera glide', min: 0, max: 0.95, step: 0.01, fmt: 'pct', when: (s) => s.camera === 'follow' },
        ],
      },
    ],
  },
  {
    id: 'sound',
    label: 'Sound',
    groups: [
      {
        title: 'Output',
        fields: [
          { key: 'sound', type: 'toggle', label: 'Enable sound' },
          { key: 'master', type: 'range', label: 'Master volume', min: 0, max: 1, step: 0.01, fmt: 'pct' },
          { key: 'sfxVolume', type: 'range', label: 'Bounce volume', min: 0, max: 1, step: 0.01, fmt: 'pct' },
          { key: 'escapeVolume', type: 'range', label: 'Escape chime', min: 0, max: 1, step: 0.01, fmt: 'pct' },
          { key: 'uiSounds', type: 'toggle', label: 'Interface clicks' },
        ],
      },
      {
        title: 'Instrument',
        fields: [
          {
            key: 'kit',
            type: 'select',
            label: 'Bounce voice',
            options: [
              S('chime', 'Chime'), S('marimba', 'Marimba'), S('glass', 'Glass'),
              S('retro', 'Retro 8-bit'), S('pluck', 'Nylon pluck'), S('deep', 'Deep bowl'),
            ],
          },
          {
            key: 'scale',
            type: 'select',
            label: 'Musical scale',
            options: [
              S('pentatonicMinor', 'Pentatonic minor'), S('pentatonicMajor', 'Pentatonic major'),
              S('major', 'Major'), S('minor', 'Natural minor'), S('lydian', 'Lydian'),
              S('blues', 'Blues'), S('chromatic', 'Chromatic'),
            ],
          },
          {
            key: 'root',
            type: 'select',
            label: 'Root note',
            options: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].map((n) => S(n, n)),
          },
          { type: 'button', label: 'Hear a bounce', action: 'preview', icon: '▶' },
        ],
      },
      {
        title: 'Atmosphere',
        fields: [
          { key: 'ambient', type: 'toggle', label: 'Ambient drone' },
          { key: 'ambientVolume', type: 'range', label: 'Drone volume', min: 0, max: 1, step: 0.01, fmt: 'pct', when: (s) => s.ambient },
          { key: 'reverb', type: 'range', label: 'Reverb', min: 0, max: 1, step: 0.01, fmt: 'pct' },
        ],
      },
    ],
  },
];
