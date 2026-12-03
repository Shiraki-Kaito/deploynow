/** 引き継ぎコードの発行・コピーと、別の子への切り替え操作を管理する。 */
export function createRecoveryUI({ request, getState, onIssued }) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('recovery-dialog');
  let busy = false;
  let snapshot = null;
  function setBusy(value) {
    busy = value;
    for (const id of ['issue-recovery', 'restore-pet', 'close-recovery']) $(id).disabled = value;
    dialog.setAttribute('aria-busy', String(value));
  }
  function clearSecrets() {
    $('recovery-code').value = '';
    $('restore-code').value = '';
    $('recovery-output').hidden = true;
    $('restore-confirm').checked = false;
    $('recovery-replace').checked = false;
  }
  async function open() {
    clearSecrets();
    $('recovery-message').textContent = '';
    $('recovery-issue-section').hidden = true;
    snapshot = null;
    dialog.showModal();
    const current = getState()?.pet;
    $('recovery-current').textContent = current?.onboardingComplete
      ? `いまの子は「${current.name}」。この子にも戻りたい場合は、先にコードを保管してください。切り替えても保存済みの子は削除されません。`
      : '前の端末で保管したコードを入力すると、同じ子に戻れます。';
    setBusy(true);
    try {
      if (current) {
        const result = await request('me');
        if (result.pet.id !== current.id)
          throw new Error('別の画面でうちの子が変わりました。ページを開き直してください。');
        snapshot = result.pet;
        $('recovery-issue-section').hidden = !snapshot.onboardingComplete;
        $('recovery-replace-row').hidden = !snapshot.recoveryIssuedAt;
        $('issue-recovery').textContent = snapshot.recoveryIssuedAt
          ? '新しいコードを発行'
          : 'この子のコードを発行';
      }
    } catch (error) {
      $('recovery-message').textContent = error.message;
    } finally {
      setBusy(false);
    }
  }
  for (const id of ['open-recovery', 'picker-restore', 'loading-restore']) $(id).onclick = open;
  $('close-recovery').onclick = () => dialog.close();
  dialog.addEventListener('cancel', (event) => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener('close', clearSecrets);
  $('issue-recovery').onclick = async () => {
    if (busy || !snapshot) return;
    if (snapshot.recoveryIssuedAt && !$('recovery-replace').checked) {
      $('recovery-message').textContent = '以前のコードが使えなくなることを確認してください。';
      $('recovery-replace').focus();
      return;
    }
    setBusy(true);
    $('recovery-message').textContent = '';
    // 再発行の応答が途切れても、失効した可能性のある旧コードを表示し続けない。
    $('recovery-code').value = '';
    $('recovery-output').hidden = true;
    try {
      const result = await request('recovery', 'POST', {
        expectedPetId: snapshot.id,
        revision: snapshot.revision,
      });
      onIssued(result.pet, snapshot.revision);
      snapshot = result.pet;
      $('recovery-code').value = result.recoveryCode;
      $('recovery-output').hidden = false;
      $('recovery-output').scrollIntoView({ block: 'nearest' });
      $('recovery-replace-row').hidden = false;
      $('recovery-replace').checked = false;
      $('issue-recovery').textContent = '新しいコードを発行';
      $('recovery-message').textContent = '発行しました。閉じる前に必ず保管してください。';
    } catch (error) {
      $('recovery-message').textContent =
        error.message + ' 発行結果が不明な場合は、開き直して再発行してください。';
    } finally {
      setBusy(false);
    }
  };
  $('copy-recovery').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('recovery-code').value);
      $('recovery-message').textContent =
        'コピーしました。自分だけが見られる場所へ保管してください。';
    } catch {
      $('recovery-code').focus();
      $('recovery-code').select();
      $('recovery-code').setSelectionRange(0, $('recovery-code').value.length);
      $('recovery-message').textContent = 'コードを選択しました。長押しなどでコピーしてください。';
    }
  };
  $('restore-form').onsubmit = async (event) => {
    event.preventDefault();
    if (busy || !$('restore-confirm').checked) return;
    setBusy(true);
    $('recovery-message').textContent = 'うちの子を探しています…';
    try {
      await request('restore', 'POST', { code: $('restore-code').value });
      clearSecrets();
      // 描画・編集途中の状態と、別の子を取得した古い応答を丸ごと破棄する。
      location.reload();
    } catch (error) {
      $('recovery-message').textContent = error.message;
      setBusy(false);
    }
  };
}
