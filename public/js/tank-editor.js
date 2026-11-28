import { createLayoutHistory } from './layout-history.js';
import {
  DECOR_TYPES,
  MAX_DECORATIONS,
  decorationsFor,
  LAYOUT_BOUNDS,
  translatedDecoration,
} from './tank-layout.js';
const $ = (id) => document.getElementById(id);
const round = (value) => Math.round(value * 100) / 100;
const NUDGE_STEP = 0.1;
const ROTATION_STEP = 15;
const DRAG_START_PIXELS = 8;
const NUDGE_MOVES = {
  left: [-NUDGE_STEP, 0],
  right: [NUDGE_STEP, 0],
  up: [0, -NUDGE_STEP],
  down: [0, NUDGE_STEP],
};

/** 上面図の操作と編集中の配置を所有する。保存はhome-uiが担当する。 */
export function createTankEditor(onChange, onSelection = () => {}) {
  let items = [],
    selected = null,
    dragging = null,
    dragStart = null,
    dragOrigin = null;
  const map = $('tank-map');
  map.tabIndex = -1;
  const history = createLayoutHistory();
  let sliderEditing = false;
  const snapshot = () => ({ items, selected });
  const remember = () => history.remember(snapshot());
  function restore(value) {
    if (!value) return;
    ({ items, selected } = value);
    changed();
  }
  $('undo-layout').onclick = () => restore(history.undo(snapshot()));
  $('redo-layout').onclick = () => restore(history.redo(snapshot()));
  $('decor-selection').onchange = () => {
    selected = $('decor-selection').value;
    render();
  };
  const selectedItem = () => items.find((item) => item.id === selected);
  function render() {
    const mapHadFocus = document.activeElement === map;
    const focusedId = map.contains(document.activeElement)
      ? document.activeElement.dataset.id
      : null;
    map.replaceChildren();
    $('decor-selection').replaceChildren();
    for (const item of items) {
      const button = document.createElement('button'),
        shape = DECOR_TYPES[item.type];
      button.type = 'button';
      button.dataset.id = item.id;
      button.setAttribute('aria-label', `${shape.name} ${items.indexOf(item) + 1}`);
      button.title = button.getAttribute('aria-label');
      button.setAttribute('aria-pressed', String(item.id === selected));
      button.style.left = `${((item.x + 2.8) / 5.6) * 100}%`;
      button.style.top = `${((item.z + 4) / 4.6) * 100}%`;
      button.style.width = `${((shape.radius * 2 * item.scale) / 5.6) * 100}%`;
      button.style.height = `${((shape.radius * 2 * item.scale) / 4.6) * 100}%`;
      button.style.background = item.color ?? shape.color;
      button.style.transform = 'translate(-50%,-50%)';
      const symbol = document.createElement('span');
      // 上から見ると、Three.js の正のY回転は画面上の反時計回り。
      symbol.style.transform = `rotate(${-item.rotation}deg)`;
      symbol.textContent = item.type === 'rock' ? '◆' : item.type === 'coral' ? '✣' : '❧';
      button.append(symbol);
      button.onclick = () => {
        selected = item.id;
        render();
      };
      map.append(button);
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = `${shape.name} ${items.indexOf(item) + 1}`;
      $('decor-selection').append(option);
    }
    $('decor-selection').value = selected ?? '';
    $('decor-selection').disabled = !items.length;
    onSelection(selected);
    if (focusedId || mapHadFocus)
      (
        map.querySelector(`[data-id="${focusedId}"]`) ??
        map.querySelector(`[data-id="${selected}"]`) ??
        map
      ).focus({ preventScroll: true });
    $('undo-layout').disabled = !history.canUndo;
    $('redo-layout').disabled = !history.canRedo;
    $('duplicate-decoration').disabled = items.length >= MAX_DECORATIONS;
    const item = selectedItem();
    $('decoration-controls').hidden = !item;
    $('decoration-count').textContent = `${items.length} / ${MAX_DECORATIONS} 個`;
    for (const button of document.querySelectorAll('[data-add-decor]'))
      button.disabled = items.length >= MAX_DECORATIONS;
    if (!item) return;
    $('decoration-name').textContent = DECOR_TYPES[item.type].name;
    $('decor-color').value = item.color ?? DECOR_TYPES[item.type].materialColor;
    $('reset-decor-color').disabled = item.color === undefined;
    for (const key of ['x', 'z', 'scale', 'rotation']) {
      $('decor-' + key).value = item[key];
      $('decor-' + key + '-value').textContent =
        key === 'rotation'
          ? `${item[key]}°`
          : key === 'scale'
            ? `${item[key].toFixed(2)}倍`
            : item[key].toFixed(2);
    }
  }
  function changed() {
    render();
    onChange();
  }
  function nudge(deltaX, deltaZ, rotationDelta = 0) {
    const item = selectedItem();
    if (!item) return;
    const next = translatedDecoration(item, deltaX, deltaZ);
    const rotation = rotationDelta ? (item.rotation + rotationDelta + 360) % 360 : item.rotation;
    if (item.x === next.x && item.z === next.z && item.rotation === rotation) return;
    remember();
    Object.assign(item, next, { rotation });
    changed();
  }
  $('decor-color').onchange = () => {
    const item = selectedItem();
    const color = $('decor-color').value;
    if (!item || color === (item.color ?? DECOR_TYPES[item.type].materialColor)) return;
    remember();
    item.color = color;
    changed();
  };
  $('reset-decor-color').onclick = () => {
    const item = selectedItem();
    if (!item || item.color === undefined) return;
    remember();
    delete item.color;
    changed();
  };
  for (const button of document.querySelectorAll('[data-nudge]'))
    button.onclick = () => nudge(...NUDGE_MOVES[button.dataset.nudge]);
  $('rotate-left').onclick = () => nudge(0, 0, ROTATION_STEP);
  $('rotate-right').onclick = () => nudge(0, 0, -ROTATION_STEP);
  for (const button of document.querySelectorAll('[data-add-decor]'))
    button.onclick = () => {
      if (items.length >= MAX_DECORATIONS) return;
      const item = {
        id: crypto.randomUUID(),
        type: button.dataset.addDecor,
        x: round(((items.length % 3) - 1) * 0.8),
        z: round(-1.5 - Math.floor(items.length / 3) * 0.3),
        scale: 1,
        rotation: 0,
      };
      remember();
      items.push(item);
      selected = item.id;
      changed();
    };
  for (const key of ['x', 'z', 'scale', 'rotation']) {
    $('decor-' + key).onchange = () => {
      sliderEditing = false;
    };
    $('decor-' + key).oninput = () => {
      const item = selectedItem();
      if (!item) return;
      if (!sliderEditing) {
        remember();
        sliderEditing = true;
      }
      item[key] = Number($('decor-' + key).value);
      changed();
    };
  }
  $('duplicate-decoration').onclick = () => {
    const source = selectedItem();
    if (!source || items.length >= MAX_DECORATIONS) return;
    remember();
    const item = {
      ...source,
      id: crypto.randomUUID(),
      x: round(
        Math.min(LAYOUT_BOUNDS.maxX, source.x + (source.x > LAYOUT_BOUNDS.maxX - 0.4 ? -0.4 : 0.4)),
      ),
      z: round(
        Math.max(LAYOUT_BOUNDS.minZ, source.z + (source.z < LAYOUT_BOUNDS.minZ + 0.4 ? 0.4 : -0.4)),
      ),
    };
    items.push(item);
    selected = item.id;
    changed();
  };
  $('remove-decoration').onclick = () => {
    remember();
    items = items.filter((item) => item.id !== selected);
    selected = items.at(-1)?.id ?? null;
    changed();
  };
  map.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary || dragging !== null) return;
    const button = event.target.closest('[data-id]');
    if (!button) return;
    event.preventDefault();
    selected = button.dataset.id;
    dragOrigin = { ...selectedItem(), clientX: event.clientX, clientY: event.clientY };
    dragStart = structuredClone(snapshot());
    dragging = event.pointerId;
    map.setPointerCapture(event.pointerId);
    render();
  });
  map.addEventListener('pointermove', (event) => {
    if (dragging !== event.pointerId) return;
    // 指先の揺れで配置を変えず、ドラッグ開始後は元の位置まで滑らかに戻せる。
    if (
      dragStart &&
      Math.hypot(event.clientX - dragOrigin.clientX, event.clientY - dragOrigin.clientY) <
        DRAG_START_PIXELS
    )
      return;
    const item = selectedItem(),
      rect = map.getBoundingClientRect();
    const next = translatedDecoration(
      dragOrigin,
      ((event.clientX - dragOrigin.clientX) / rect.width) *
        (LAYOUT_BOUNDS.maxX - LAYOUT_BOUNDS.minX),
      ((event.clientY - dragOrigin.clientY) / rect.height) *
        (LAYOUT_BOUNDS.maxZ - LAYOUT_BOUNDS.minZ),
    );
    if (item.x === next.x && item.z === next.z) return;
    if (dragStart) {
      history.remember(dragStart);
      dragStart = null;
    }
    Object.assign(item, next);
    changed();
  });
  const stop = (event) => {
    if (event.pointerId !== dragging) return;
    dragging = null;
    dragStart = null;
    dragOrigin = null;
  };
  map.addEventListener('pointerup', stop);
  map.addEventListener('pointercancel', stop);
  map.addEventListener('lostpointercapture', stop);
  map.addEventListener('focusin', (event) => {
    const id = event.target.closest('[data-id]')?.dataset.id;
    if (!id || id === selected) return;
    selected = id;
    render();
  });
  map.addEventListener('keydown', (event) => {
    const button = event.target.closest('[data-id]');
    if (event.altKey) return;
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      restore(key === 'y' || event.shiftKey ? history.redo(snapshot()) : history.undo(snapshot()));
      return;
    }
    if (!button) return;
    const move = event.key.startsWith('Arrow')
      ? NUDGE_MOVES[event.key.slice(5).toLowerCase()]
      : null;
    const rotate = event.key.toLowerCase() === 'r';
    if (!move && !rotate) return;
    event.preventDefault();
    selected = button.dataset.id;
    if (rotate) nudge(0, 0, event.shiftKey ? ROTATION_STEP : -ROTATION_STEP);
    else nudge(...move);
    map.querySelector(`[data-id="${selected}"]`).focus();
  });
  return {
    select(id) {
      if (!items.some((item) => item.id === id)) return false;
      selected = id;
      render();
      return true;
    },
    replace(home) {
      remember();
      items = structuredClone(decorationsFor(home));
      selected = items[0]?.id ?? null;
      changed();
    },
    load(home) {
      history.reset();
      sliderEditing = false;
      items = structuredClone(decorationsFor(home));
      selected = items[0]?.id ?? null;
      render();
    },
    value: () => structuredClone(items),
  };
}
