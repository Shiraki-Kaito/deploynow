import { SPECIES_GUIDE } from './species-guide.js';

export function createSpeciesPicker(species, { preview, choose, cancel }) {
  const root = document.getElementById('species-picker');
  const strip = document.getElementById('species-strip');
  const selectButton = document.getElementById('choose-species');
  let index = 0,
    generation = 0,
    opened = false,
    pointer = null;
  const buttons = species.map((item, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.ja;
    button.onclick = () => select(i);
    strip.append(button);
    return button;
  });
  async function select(next) {
    index = (next + species.length) % species.length;
    const version = ++generation;
    const item = species[index],
      guide = SPECIES_GUIDE[item.id];
    document.getElementById('picker-name').textContent = item.ja;
    document.getElementById('picker-en').textContent = item.en || 'OCEAN COMPANION';
    document.getElementById('picker-tag').textContent = guide.tag;
    document.getElementById('picker-look').textContent = guide.look;
    document.getElementById('picker-swim').textContent = guide.swim;
    document.getElementById('picker-count').textContent = `${index + 1} / ${species.length}`;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    buttons[index].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    selectButton.disabled = true;
    document.getElementById('picker-status').textContent = '海に呼んでいます…';
    try {
      await preview(item.id);
      if (!opened || version !== generation) return;
      selectButton.disabled = false;
      document.getElementById('picker-status').textContent = '';
    } catch {
      if (version === generation)
        document.getElementById('picker-status').textContent =
          '読み込めませんでした。もう一度この子を選んでください。';
    }
  }
  document.getElementById('picker-prev').onclick = () => select(index - 1);
  document.getElementById('picker-next').onclick = () => select(index + 1);
  document.getElementById('picker-cancel').onclick = cancel;
  selectButton.onclick = () => choose(species[index].id);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(index + (event.key === 'ArrowRight' ? 1 : -1));
    }
    if (event.key === 'Escape' && !document.getElementById('picker-cancel').hidden) cancel();
  });
  const swipe = document.getElementById('picker-swipe');
  swipe.onpointerdown = (event) => {
    pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    swipe.setPointerCapture(event.pointerId);
  };
  swipe.onpointerup = (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x,
      dy = event.clientY - pointer.y;
    pointer = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) select(index + (dx < 0 ? 1 : -1));
  };
  swipe.onpointercancel = () => {
    pointer = null;
  };
  return {
    open(id, firstVisit) {
      opened = true;
      root.hidden = false;
      document.getElementById('picker-cancel').hidden = firstVisit;
      root.focus();
      return select(
        Math.max(
          0,
          species.findIndex((item) => item.id === id),
        ),
      );
    },
    close() {
      opened = false;
      generation++;
      root.hidden = true;
    },
  };
}
