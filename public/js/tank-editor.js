import { DECOR_TYPES, MAX_DECORATIONS, decorationsFor, LAYOUT_BOUNDS } from './tank-layout.js';
const $ = (id) => document.getElementById(id);
const round = (value) => Math.round(value * 100) / 100;

/** 上面図の操作と編集中の配置を所有する。保存はhome-uiが担当する。 */
export function createTankEditor(onChange) {
  let items = [],
    selected = null,
    dragging = null;
  const map = $('tank-map');
  const selectedItem = () => items.find((item) => item.id === selected);
  function render() {
    map.replaceChildren();
    for (const item of items) {
      const button = document.createElement('button'),
        shape = DECOR_TYPES[item.type];
      button.type = 'button';
      button.dataset.id = item.id;
      button.setAttribute('aria-label', `${shape.name} ${items.indexOf(item) + 1}`);
      button.setAttribute('aria-pressed', String(item.id === selected));
      button.style.left = `${((item.x + 2.8) / 5.6) * 100}%`;
      button.style.top = `${((item.z + 4) / 4.6) * 100}%`;
      button.style.width = `${((shape.radius * 2 * item.scale) / 5.6) * 100}%`;
      button.style.background = shape.color;
      button.style.transform = `translate(-50%,-50%) rotate(${item.rotation}deg)`;
      button.textContent = item.type === 'rock' ? '◆' : item.type === 'coral' ? '✣' : '❧';
      button.onclick = () => {
        selected = item.id;
        render();
      };
      map.append(button);
    }
    const item = selectedItem();
    $('decoration-controls').hidden = !item;
    $('decoration-count').textContent = `${items.length} / ${MAX_DECORATIONS} 個`;
    for (const button of document.querySelectorAll('[data-add-decor]'))
      button.disabled = items.length >= MAX_DECORATIONS;
    if (!item) return;
    $('decoration-name').textContent = DECOR_TYPES[item.type].name;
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
      items.push(item);
      selected = item.id;
      changed();
    };
  for (const key of ['x', 'z', 'scale', 'rotation'])
    $('decor-' + key).oninput = () => {
      const item = selectedItem();
      if (!item) return;
      item[key] = Number($('decor-' + key).value);
      changed();
    };
  $('remove-decoration').onclick = () => {
    items = items.filter((item) => item.id !== selected);
    selected = items.at(-1)?.id ?? null;
    changed();
  };
  map.addEventListener('pointerdown', (event) => {
    const button = event.target.closest('[data-id]');
    if (!button) return;
    event.preventDefault();
    selected = button.dataset.id;
    dragging = event.pointerId;
    map.setPointerCapture(event.pointerId);
    render();
  });
  map.addEventListener('pointermove', (event) => {
    if (dragging !== event.pointerId) return;
    const item = selectedItem(),
      rect = map.getBoundingClientRect();
    item.x = round(
      Math.max(
        LAYOUT_BOUNDS.minX,
        Math.min(LAYOUT_BOUNDS.maxX, ((event.clientX - rect.left) / rect.width) * 5.6 - 2.8),
      ),
    );
    item.z = round(
      Math.max(
        LAYOUT_BOUNDS.minZ,
        Math.min(LAYOUT_BOUNDS.maxZ, ((event.clientY - rect.top) / rect.height) * 4.6 - 4),
      ),
    );
    changed();
  });
  const stop = () => {
    dragging = null;
  };
  map.addEventListener('pointerup', stop);
  map.addEventListener('pointercancel', stop);
  map.addEventListener('lostpointercapture', stop);
  return {
    load(home) {
      items = structuredClone(decorationsFor(home));
      selected = items[0]?.id ?? null;
      render();
    },
    value: () => structuredClone(items),
  };
}
