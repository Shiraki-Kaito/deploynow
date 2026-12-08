import { arrivalSummary } from './arrival-summary.js';
import { SEA_GUIDES } from './voyage.js';

/** 端末で前回見た時刻を覚え、再訪時だけ便りを一枚表示する。 */
export function createArrivalUI({ getState, showJournal }) {
  const dialog = document.getElementById('arrival-dialog');
  let previous = null,
    petId = null,
    offered = false;
  function read(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value &&
        Number.isFinite(value.at) &&
        Number.isFinite(value.progress) &&
        value.progress >= 0 &&
        value.progress <= 1
        ? value
        : null;
    } catch {
      return null;
    } // 保存禁止・壊れた端末記録でもサーバーのペットは利用できる。
  }
  function remember() {
    const state = getState();
    if (!state?.pet.onboardingComplete) return;
    try {
      localStorage.setItem(
        `uminoco:last-visit:${state.pet.id}`,
        JSON.stringify({
          at: Date.now(),
          progress: state.pet.growth?.progress || 0,
        }),
      );
    } catch {
      /* 端末の補助記録のみ。ペットの保存には影響しない。 */
    }
  }
  function offer() {
    const state = getState();
    if (!state || document.hidden) return;
    if (petId !== state.pet.id) {
      petId = state.pet.id;
      previous = read(`uminoco:last-visit:${petId}`);
      offered = false;
    }
    if (offered || !state.pet.onboardingComplete || document.querySelector('dialog[open]')) return;
    offered = true;
    const summary = arrivalSummary(state.pet, previous, Date.now());
    remember();
    if (!summary) return;
    document.getElementById('arrival-title').textContent = `${state.pet.name}から、おかえりの便り`;
    const list = document.getElementById('arrival-lines');
    list.replaceChildren();
    for (const line of summary.lines) {
      const item = document.createElement('li');
      item.textContent = line;
      list.append(item);
    }
    const guide = SEA_GUIDES.find((sea) => sea.id === summary.seaId);
    const figure = document.getElementById('arrival-figure');
    figure.hidden = !guide;
    if (guide) {
      document.getElementById('arrival-photo').src = guide.photo.src;
      document.getElementById('arrival-photo').alt = guide.photo.caption;
      const credit = document.getElementById('arrival-credit');
      credit.textContent = `${guide.name}のイメージ · 写真：${guide.photo.credit}`;
      credit.href = guide.photo.url;
    }
    dialog.showModal();
  }
  document.getElementById('arrival-close').onclick = () => dialog.close();
  document.getElementById('arrival-journal').onclick = () => {
    dialog.close();
    showJournal();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      remember();
      previous = read(`uminoco:last-visit:${petId}`);
      offered = false;
    }
  });
  window.addEventListener('pagehide', remember);
  return { offer, remember };
}
