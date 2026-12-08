const SAVE_NOTICE_MS = 2400;
const RECONNECT_NOTICE_MS = 7000;

/** 通信の進行と失敗を表示する。再接続は読み取りだけで保存状態を確認する。 */
export function createConnectionUI({ reconnect }) {
  const root = document.getElementById('network-notice');
  const text = document.getElementById('network-message');
  const retry = document.getElementById('network-retry');
  let pending = 0,
    failure = '',
    failedAction = '',
    timer;
  function render() {
    clearTimeout(timer);
    root.hidden = false;
    retry.hidden = !failure || pending > 0;
    text.textContent = pending ? '海に保存しています…' : failure || '海に保存しました';
    if (!pending && !failure)
      timer = setTimeout(() => {
        root.hidden = true;
      }, SAVE_NOTICE_MS);
  }
  retry.onclick = async () => {
    retry.disabled = true;
    text.textContent = '保存状態を確認しています…';
    try {
      await reconnect();
      failure = '';
      text.textContent =
        '最新の状態を確認しました。反映されていない操作は、もう一度お試しください。';
      retry.hidden = true;
      timer = setTimeout(() => {
        root.hidden = true;
      }, RECONNECT_NOTICE_MS);
    } catch (error) {
      failure = error.message;
      render();
    } finally {
      retry.disabled = false;
    }
  };
  return {
    async run(action, method, task) {
      // 定期取得・来訪記録は成功時に画面を騒がせず、失敗時は知らせる。
      const visible = method !== 'GET' && !['session', 'memory'].includes(action);
      if (visible) {
        pending++;
        render();
      }
      try {
        const result = await task();
        if (failure && failedAction === action) {
          failure = '';
          render();
        }
        return result;
      } catch (error) {
        failure = error.message;
        failedAction = action;
        render();
        throw error;
      } finally {
        if (visible) {
          pending--;
          render();
        }
      }
    },
  };
}
