const IDLE_DELAY_MS = 8000;

/** 鑑賞中だけ補助表示を薄くし、操作・フォーカス・画面復帰ですぐに戻す。 */
export function installQuietUI({ canRest }) {
  let timer;
  function wake() {
    clearTimeout(timer);
    document.body.classList.remove('ui-resting');
    timer = setTimeout(() => {
      const active = document.activeElement;
      const keyboardFocus = active && active !== document.body && active.matches(':focus-visible');
      if (
        canRest() &&
        !document.hidden &&
        !keyboardFocus &&
        !document.querySelector('dialog[open]') &&
        !document.body.classList.contains('learning')
      )
        document.body.classList.add('ui-resting');
    }, IDLE_DELAY_MS);
  }
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'focusin', 'wheel'])
    document.addEventListener(event, wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  wake();
  return { wake };
}
