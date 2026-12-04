// Schema-driven settings drawer, preset rail and toasts.

const el = (tag, cls) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  return n;
};

function format(field, value) {
  if (field.fmt === 'pct') return Math.round(value * 100) + '%';
  if (field.fmt === 'deg') return Math.round(value) + '°';
  if (field.fmt === 'px') return Math.round(value) + 'px';
  if (field.fmt === 'x') return Number(value).toFixed(2) + '×';
  return String(value);
}

export function createUI({ S, presets, tabs, onChange, onPreset, onAction, onOpenChange }) {
  const controls = [];
  const rail = document.getElementById('preset-rail');
  const tabsEl = document.getElementById('tabs');
  tabsEl.setAttribute('role', 'tablist');
  const bodyEl = document.getElementById('panel-body');
  const titleEl = document.getElementById('panel-preset');
  const panel = document.getElementById('panel');
  const btnSettings = document.getElementById('btn-settings');
  const toastEl = document.getElementById('toast');
  const panels = new Map();
  let toastTimer = 0;

  /* preset rail */
  for (const p of presets) {
    const b = el('button', 'preset');
    b.type = 'button';
    b.dataset.preset = p.id;
    b.setAttribute('aria-pressed', 'false');
    b.style.setProperty('--c1', p.patch.ringColor);
    b.style.setProperty('--c2', p.patch.accent);
    b.style.setProperty('--bg', p.patch.bg1);
    const thumb = el('span', 'preset-thumb');
    const name = el('span', 'preset-name');
    name.textContent = p.name;
    b.append(thumb, name);
    b.addEventListener('click', () => onPreset(p.id));
    rail.append(b);
  }

  /* tabs */
  const tabButtons = new Map();
  for (const tab of tabs) {
    const btn = el('button', 'tab');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.dataset.tab = tab.id;
    btn.textContent = tab.label;
    btn.addEventListener('click', () => setTab(tab.id, true));
    tabsEl.append(btn);
    tabButtons.set(tab.id, btn);

    const panelEl = el('div', 'tabpanel');
    panelEl.dataset.tab = tab.id;
    panelEl.setAttribute('role', 'tabpanel');
    panelEl.setAttribute('aria-label', tab.label);
    bodyEl.append(panelEl);
    panels.set(tab.id, panelEl);

    for (const group of tab.groups) {
      const section = el('div', 'group');
      const gTitle = el('div', 'group-title');
      gTitle.textContent = group.title;
      section.append(gTitle);
      for (const field of group.fields) {
        const ctrl = buildField(field, section);
        if (ctrl) controls.push(ctrl);
      }
      panelEl.append(section);
    }
  }

  function buildField(field, parent) {
    if (field.type === 'button') {
      const wrap = el('div', 'field');
      const btn = el('button', 'btn ghost wide');
      btn.type = 'button';
      btn.textContent = (field.icon ? field.icon + '  ' : '') + field.label;
      btn.addEventListener('click', () => onAction(field.action || field.key));
      wrap.append(btn);
      parent.append(wrap);
      return null;
    }
    const key = field.key;
    if (field.type === 'range') {
      const wrap = el('div', 'field');
      wrap.dataset.field = key;
      const head = el('div', 'field-head');
      const label = el('label');
      label.htmlFor = 'f-' + key;
      label.textContent = field.label;
      const val = el('span', 'field-val');
      head.append(label, val);
      const input = document.createElement('input');
      input.type = 'range';
      input.id = 'f-' + key;
      input.min = field.min;
      input.max = field.max;
      input.step = field.step;
      input.setAttribute('aria-label', field.label);
      wrap.append(head, input);

      const setFill = (v) => {
        const pct = ((v - field.min) / (field.max - field.min)) * 100;
        input.style.setProperty('--p', pct.toFixed(2) + '%');
      };
      const paint = (v) => {
        val.textContent = format(field, v);
        setFill(v);
      };
      input.addEventListener('input', () => {
        const v = Number(input.value);
        paint(v);
        onChange(key, v, false);
      });
      input.addEventListener('change', () => onChange(key, Number(input.value), true));

      let chipEls = [];
      if (field.chips) {
        const chips = el('div', 'chips');
        for (const c of field.chips) {
          const chip = el('button', 'chip');
          chip.type = 'button';
          chip.setAttribute('aria-pressed', 'false');
          chip.textContent = c.toLocaleString();
          chip.addEventListener('click', () => onChange(key, c, true));
          chips.append(chip);
          chipEls.push(chip);
        }
        wrap.append(chips);
      }
      parent.append(wrap);
      return {
        key,
        update(v) {
          input.value = v;
          paint(Number(v));
          chipEls.forEach((chip, i) => {
            const on = Number(field.chips[i]) === Number(v);
            chip.classList.toggle('active', on);
            chip.setAttribute('aria-pressed', String(on));
          });
        },
        setMax(max) {
          field.max = max;
          input.max = max;
          if (Number(S[key]) > max) S[key] = max;
          input.value = S[key];
          paint(Number(S[key]));
        },
      };
    }

    if (field.type === 'toggle') {
      const wrap = el('div', 'field row');
      wrap.dataset.field = key;
      const label = el('span', 'label');
      label.textContent = field.label;
      const btn = el('button', 'switch');
      btn.type = 'button';
      btn.id = 'f-' + key;
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-label', field.label);
      btn.addEventListener('click', () => {
        const v = btn.getAttribute('aria-checked') !== 'true';
        btn.setAttribute('aria-checked', String(v));
        onChange(key, v, true);
      });
      wrap.append(label, btn);
      parent.append(wrap);
      return {
        key,
        update(v) {
          btn.setAttribute('aria-checked', String(Boolean(v)));
        },
      };
    }

    if (field.type === 'color') {
      const wrap = el('div', 'field row');
      wrap.dataset.field = key;
      const label = el('span', 'label');
      label.textContent = field.label;
      const swatch = el('label', 'swatch');
      const input = document.createElement('input');
      input.type = 'color';
      input.id = 'f-' + key;
      input.value = S[key];
      input.setAttribute('aria-label', field.label);
      const code = el('span', 'swatch-code');
      code.textContent = S[key].toUpperCase();
      input.addEventListener('input', () => {
        code.textContent = input.value.toUpperCase();
        onChange(key, input.value, false);
      });
      input.addEventListener('change', () => onChange(key, input.value, true));
      swatch.append(input, code);
      wrap.append(label, swatch);
      parent.append(wrap);
      return {
        key,
        update(v) {
          input.value = v;
          code.textContent = String(v).toUpperCase();
        },
      };
    }

    if (field.type === 'select') {
      const wrap = el('div', 'field row');
      wrap.dataset.field = key;
      const label = el('span', 'label');
      label.textContent = field.label;
      const select = document.createElement('select');
      select.id = 'f-' + key;
      select.setAttribute('aria-label', field.label);
      for (const opt of field.options) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        select.append(o);
      }
      select.addEventListener('change', () => onChange(key, select.value, true));
      wrap.append(label, select);
      parent.append(wrap);
      return {
        key,
        update(v) {
          select.value = v;
        },
      };
    }
    return null;
  }

  function refreshVisibility() {
    for (const ctrl of controls) {
      const field = findField(ctrl.key);
      if (!field || !field.when) continue;
      const wrap = bodyEl.querySelector('[data-field="' + ctrl.key + '"]');
      if (wrap) wrap.classList.toggle('hidden', !field.when(S));
    }
  }

  function findField(key) {
    for (const tab of tabs) {
      for (const group of tab.groups) {
        for (const f of group.fields) if (f.key === key) return f;
      }
    }
    return null;
  }

  let activeTab = tabs[0].id;
  function setTab(id, click) {
    activeTab = id;
    for (const [tid, btn] of tabButtons) {
      btn.classList.toggle('active', tid === id);
      btn.setAttribute('aria-selected', String(tid === id));
    }
    for (const [tid, p] of panels) p.classList.toggle('hidden', tid !== id);
    const scroll = document.getElementById('panel-body');
    if (scroll) scroll.scrollTop = 0;
    if (click) onAction('tab');
  }

  function syncAll() {
    for (const ctrl of controls) ctrl.update(S[ctrl.key]);
    refreshVisibility();
    syncPresetLabel();
    setTab(activeTab);
  }

  function syncField(key) {
    const ctrl = controls.find((c) => c.key === key);
    if (ctrl) ctrl.update(S[key]);
    refreshVisibility();
  }

  function setRangeMax(key, max) {
    const ctrl = controls.find((c) => c.key === key);
    if (ctrl && ctrl.setMax) ctrl.setMax(max);
    refreshVisibility();
  }

  function syncPresetLabel() {
    const p = presets.find((x) => x.id === S.preset);
    titleEl.textContent = p ? p.name : 'Custom';
    rail.querySelectorAll('.preset').forEach((b) => {
      const on = b.dataset.preset === S.preset;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function setOpen(open) {
    const was = isOpen();
    document.body.classList.toggle('panel-open', open);
    panel.setAttribute('aria-hidden', String(!open));
    panel.inert = !open;
    btnSettings.setAttribute('aria-expanded', String(open));
    if (was !== open && onOpenChange) onOpenChange(open);
  }

  function isOpen() {
    return document.body.classList.contains('panel-open');
  }

  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2200);
  }

  document.getElementById('btn-close').addEventListener('click', () => {
    setOpen(false);
    btnSettings.focus({ preventScroll: true });
    onAction('closePanel');
  });
  btnSettings.addEventListener('click', () => {
    setOpen(!isOpen());
    onAction('panel');
  });

  document.getElementById('btn-randomize').addEventListener('click', () => onAction('randomize'));
  document.getElementById('btn-share').addEventListener('click', () => onAction('share'));
  document.getElementById('btn-save').addEventListener('click', () => onAction('save'));

  setTab(activeTab);
  syncAll();

  return { syncAll, syncField, setRangeMax, syncPresetLabel, setOpen, isOpen, toast, setTab };
}
