// Persistence, share links and best-run records.
import { DEFAULTS, PRESETS } from './config.js';
import { TABS } from './schema.js';

const KEY = 'ringescape.settings.v1';

const FIELDS = new Map();
for (const tab of TABS) {
  for (const group of tab.groups) {
    for (const f of group.fields) {
      if (f.key) FIELDS.set(f.key, f);
    }
  }
}

const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export function normalize(input) {
  const S = { ...DEFAULTS };
  if (!input || typeof input !== 'object') return S;
  if (typeof input.preset === 'string') {
    const known = input.preset === 'custom' || PRESETS.some((p) => p.id === input.preset);
    if (known) S.preset = input.preset;
  }
  for (const [key, field] of FIELDS) {
    if (!(key in input)) continue;
    const v = input[key];
    if (field.type === 'range') {
      const n = Number(v);
      if (Number.isFinite(n)) S[key] = Math.min(field.max, Math.max(field.min, n));
    } else if (field.type === 'toggle') {
      S[key] = Boolean(v);
    } else if (field.type === 'color') {
      if (isHex(v)) S[key] = v.toLowerCase();
    } else if (field.type === 'select') {
      if (field.options.some((o) => o.value === v)) S[key] = v;
    }
  }
  return S;
}

export function loadSettings() {
  let raw = null;
  let fromHash = false;
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) raw = JSON.parse(stored);
  } catch (err) {
    /* storage unavailable */
  }
  try {
    const hash = location.hash || '';
    if (hash.startsWith('#s=')) {
      raw = { ...(raw || {}), ...decodeShare(hash.slice(3)) };
      fromHash = true;
      // A share link seeds the session once; later edits must not be shadowed
      // by a stale hash when the page is reloaded.
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch (err) {
    /* bad link */
  }
  const S = normalize(raw);
  // Adopt the shared arena into this browser, so a second reload keeps it.
  if (fromHash) saveSettings(S);
  return S;
}

let saveTimer = 0;
export function saveSettings(S) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
    } catch (err) {
      /* storage unavailable */
    }
  }, 250);
}

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64decode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded + '==='.slice((padded.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeShare(S) {
  return b64encode(JSON.stringify(S));
}

export function decodeShare(str) {
  try {
    return JSON.parse(b64decode(str));
  } catch (err) {
    return null;
  }
}

export function getBest(target) {
  try {
    return Number(localStorage.getItem('ringescape.best.' + target)) || 0;
  } catch (err) {
    return 0;
  }
}

export function setBest(target, time) {
  try {
    const prev = getBest(target);
    if (!prev || time < prev) {
      localStorage.setItem('ringescape.best.' + target, String(time));
      return true;
    }
  } catch (err) {
    /* storage unavailable */
  }
  return false;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m + ':' + String(rem).padStart(2, '0');
}
