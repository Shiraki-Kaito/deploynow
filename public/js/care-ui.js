const ACTION_NAMES = { visit: 'ごあいさつ', play: 'タップで遊ぶ', feed: 'ごはん' };

/** お世話の表示と直列の保存を管理する。演出は保存失敗と切り分ける。 */
export function createCareUI({ getState, getOcean, request, accept, onReturn }) {
  const $ = (id) => document.getElementById(id);
  let queue = Promise.resolve(),
    pending = 0,
    retryKind = null;
  function clearSaveError() {
    retryKind = null;
    $('open-care').classList.remove('care-unsaved');
    $('open-care').setAttribute('aria-label', 'きずなと今日のお世話');
    $('care-retry').hidden = true;
  }
  function render() {
    const pet = getState()?.pet;
    if (!pet?.care) return;
    $('care-title').textContent = `${pet.name}とのきずな`;
    $('care-bond').textContent = `♥ ${pet.care.bond}`;
    $('care-days').textContent = `一緒にお世話をした日：${pet.care.daysTogether}日`;
    $('care-growth').value = pet.growth.progress;
    $('care-growth-text').textContent =
      `${pet.growth.stage} · 成長 ${Math.round(pet.growth.progress * 100)}%`;
    for (const [kind, name] of Object.entries(ACTION_NAMES)) {
      const done = pet.care.actions.includes(kind);
      $(`care-${kind}-status`).textContent =
        `${done ? '♥' : '○'} ${name}${done ? ' · 今日もありがとう' : ''}`;
    }
    $('care-today').textContent = pet.care.actions.length
      ? '今日の成長は受け取りました。追加のお世話はきずなに。'
      : '今日のお世話をひとつ。ごあいさつ・遊ぶ・ごはん、どれでも1日分育ちます。';
    $('care-return').textContent =
      pet.phase === 'home' ? '水槽に戻ってふれあう' : '自由に泳ぐ姿を見守る';
    $('care-location-note').textContent =
      pet.phase === 'home'
        ? '呼ぶとごあいさつ、水の中のタップで遊び、ごはんでお世話ができます。'
        : '旅先では自由に泳ぐ姿を見守れます。タップで遊ぶ・ごはんは、水槽に帰ってから。';
  }
  function record(kind) {
    const petId = getState()?.pet.id;
    if (!petId) return;
    pending++;
    queue = queue
      .then(async () => {
        let pet = getState()?.pet;
        if (pet?.id !== petId || !pet.onboardingComplete) return;
        if (pet.care?.actions.includes(kind)) {
          if (retryKind === kind) clearSaveError();
          $('care-save-status').textContent =
            `♥ 今日の${ACTION_NAMES[kind]}は覚えています。また一緒に遊ぼう。`;
          return;
        }
        $('care-save-status').textContent = 'お世話を覚えています…';
        try {
          let result;
          try {
            result = await request('care', 'POST', { revision: pet.revision, kind });
          } catch (error) {
            if (error.status !== 409) throw error;
            const fresh = await request('me');
            if (fresh.pet.id !== petId)
              throw new Error('うちの子が切り替わりました。ページを開き直してください。');
            await accept(fresh);
            pet = getState().pet;
            result = await request('care', 'POST', { revision: pet.revision, kind });
          }
          await accept(result);
          clearSaveError();
          $('care-save-status').textContent = '♥ お世話を覚えました。少しずつ、なかよしに。';
        } catch (error) {
          retryKind = kind;
          $('care-retry').hidden = false;
          $('care-save-status').textContent = `保存できませんでした：${error.message}`;
          $('open-care').setAttribute('aria-label', 'きずな：お世話を保存できませんでした');
          $('open-care').classList.add('care-unsaved');
        }
      })
      .finally(() => {
        pending--;
        render();
      });
  }
  function open() {
    render();
    $('care-dialog').showModal();
  }
  $('open-care').onclick = open;
  $('open-care-settings').onclick = open;
  $('close-care').onclick = () => $('care-dialog').close();
  $('care-return').onclick = () => {
    $('care-dialog').close();
    onReturn?.();
  };
  $('care-greet').onclick = () => {
    if (getState()?.pet.phase === 'home') getOcean()?.showAffection();
    record('visit');
  };
  $('care-retry').onclick = () => {
    if (retryKind) record(retryKind);
  };
  return { record, render, isBusy: () => pending > 0 };
}
