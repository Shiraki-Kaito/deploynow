import { growthAt } from './life.js';
import { createTankEditor } from './tank-editor.js';
import { seaDescription } from './world.js';
const $ = (id) => document.getElementById(id);
export const homeEnvironment = (pet) => ({ ...pet, sea: seaDescription(pet.home.point) });

/** 水槽設定の編集・保存と、成長および不在表示を担当する。 */
export function createHomeUI({ getState, getOcean, request, accept, showWorld }) {
  let savedDraft = null;
  const preview = () => {
    const pet = getState().pet;
    getOcean().setEnvironment(homeEnvironment({ ...pet, home: { ...pet.home, ...draft() } }));
    $('tank-save-status').textContent =
      JSON.stringify(draft()) === savedDraft ? '保存済みの水槽' : '未保存の変更があります';
  };
  const editor = createTankEditor(preview, (id) => getOcean()?.highlightDecoration(id));
  function selectTab(name) {
    for (const button of document.querySelectorAll('[data-tank-tab]')) {
      const active = button.dataset.tankTab === name;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      $(button.getAttribute('aria-controls')).hidden = !active;
    }
    document.querySelector('.tank-editor-content').scrollTop = 0;
    if (name !== 'layout') getOcean().highlightDecoration(null);
    else getOcean().highlightDecoration($('decor-selection').value);
  }
  const tabs = [...document.querySelectorAll('[data-tank-tab]')];
  for (const [index, button] of tabs.entries()) {
    button.onclick = () => selectTab(button.dataset.tankTab);
    button.onkeydown = (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? tabs.length - 1
            : (index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      tabs[next].click();
      tabs[next].focus();
    };
  }
  function draft() {
    return {
      ...Object.fromEntries(['sand', 'decor', 'light'].map((key) => [key, $('tank-' + key).value])),
      decorations: editor.value(),
    };
  }
  $('edit-tank').onclick = () => {
    const pet = getState()?.pet;
    if (!pet) return;
    for (const key of ['sand', 'decor', 'light']) $('tank-' + key).value = pet.home[key];
    editor.load(pet.home);
    savedDraft = JSON.stringify(draft());
    $('tank-save-status').textContent = '保存済みの水槽';
    selectTab('layout');
    $('tank-adult-preview').checked = false;
    $('tank-error').textContent = '';
    $('tank-dialog').showModal();
    document.body.classList.add('tank-editing');
    getOcean().setEditing(true);
  };
  $('close-tank').onclick = () => $('tank-dialog').close();
  $('tank-dialog').addEventListener('close', () => {
    document.body.classList.remove('tank-editing');
    getOcean().highlightDecoration(null);
    getOcean().setEditing(false);
    getOcean().setAdultPreview(false);
    getOcean().setEnvironment(homeEnvironment(getState().pet));
  });
  $('tank-focus-pet').onclick = () => getOcean().focusPet();
  $('tank-focus-home').onclick = () => getOcean().resetView();
  $('tank-call').onclick = () => getOcean().previewReaction('call');
  $('tank-feed').onclick = () => getOcean().previewReaction('feed');
  $('tank-adult-preview').onchange = () =>
    getOcean().setAdultPreview($('tank-adult-preview').checked);
  $('tank-form').addEventListener('input', (event) => {
    if (['tank-sand', 'tank-light'].includes(event.target.id)) preview();
  });
  $('tank-decor').onchange = () => {
    editor.replace({ decor: $('tank-decor').value });
  };
  $('tank-form').onsubmit = async (event) => {
    event.preventDefault();
    $('save-tank').disabled = true;
    try {
      await accept(
        await request('home', 'PATCH', { revision: getState().pet.revision, ...draft() }),
      );
      $('tank-dialog').close();
    } catch (error) {
      $('tank-error').textContent = error.message;
    } finally {
      $('save-tank').disabled = false;
    }
  };
  $('go-explore').onclick = showWorld;
  $('find-pet').onclick = showWorld;
  $('return-home').onclick = async () => {
    $('return-home').disabled = true;
    try {
      await accept(await request('return', 'POST', { revision: getState().pet.revision }));
    } catch (error) {
      $('home-action-error').textContent = error.message;
    } finally {
      $('return-home').disabled = false;
    }
  };
  return {
    render(now) {
      const pet = getState().pet,
        home = pet.phase === 'home';
      const growth = growthAt(pet.createdAt, now);
      const minutes = Math.max(
        1,
        Math.ceil((pet.journey.startedAt + pet.journey.durationMs - now) / 60000),
      );
      $('growth-label').textContent =
        `${growth.stage} · お迎えから${growth.ageDays}日 / 30日でおとなへ`;
      $('home-status').textContent = home
        ? '水槽でのんびり'
        : pet.phase === 'returning'
          ? '水槽へ帰っています'
          : '海へお出かけ中';
      if (!home && !$('tank-dialog').open) $('activity').textContent = $('home-status').textContent;
      $('home-schedule').textContent = home
        ? `あと約${minutes}分でお出かけ。水の中をタップして遊ぼう。`
        : '帰宅すると、この水槽で一緒に過ごせます。';
      $('away-card').hidden = home;
      $('away-location').textContent = `いまは ${pet.sea.name} を泳いでいます。`;
      $('away-time').textContent =
        pet.phase === 'returning'
          ? `帰宅まで約${minutes}分`
          : `${pet.journey.destination}まで約${minutes}分。その後、水槽へ帰ります。`;
      $('return-home').hidden = pet.phase === 'returning';
      for (const id of ['call', 'feed', 'photo', 'follow-pet']) $(id).disabled = !home;
      $('world-home').textContent = pet.home.name;
      $('world-current').textContent = home ? `${pet.home.name}の水槽` : pet.sea.name;
      $('world-target').textContent = home ? '水槽で休憩中' : pet.journey.destination;
    },
  };
}
