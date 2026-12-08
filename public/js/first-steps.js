const STEPS = [
  [
    'まずは、ふれあってみよう',
    '水槽の水の中をタップ、または「呼ぶ」を押してみよう。泳いで来て、ハートで気持ちを伝えます。',
  ],
  ['ごはんをあげよう', '下の「ごはん」を押してみよう。今日のお世話が成長につながります。'],
  [
    '世界の海へ出かけよう',
    '海の地図のタグを選ぶと、写真と解説が開きます。旅先では泳ぎを見守れます。',
  ],
];

/** お迎え直後の三つの操作を案内する。保存済みなら次回は繰り返さない。 */
export function createFirstSteps({ showWorld }) {
  const root = document.getElementById('first-steps');
  let step = 0,
    key = '';
  function finish() {
    root.hidden = true;
    document.body.classList.remove('learning');
    document.querySelector('.tutorial-target')?.classList.remove('tutorial-target');
    try {
      localStorage.setItem(key, 'done');
    } catch {
      /* 案内の既読のみ端末に保存する。 */
    }
  }
  function render() {
    document.body.classList.add('learning');
    root.hidden = false;
    document.getElementById('first-step-title').textContent = `${step + 1}/3 · ${STEPS[step][0]}`;
    document.getElementById('first-step-text').textContent = STEPS[step][1];
    document.getElementById('first-step-next').textContent = step === 2 ? '海の地図を開く' : '次へ';
    document.querySelector('.tutorial-target')?.classList.remove('tutorial-target');
    document.getElementById(['call', 'feed', 'nav-world'][step]).classList.add('tutorial-target');
  }
  document.getElementById('first-step-skip').onclick = finish;
  document.getElementById('first-step-next').onclick = () => {
    if (step < 2) {
      step++;
      render();
    } else {
      finish();
      showWorld();
    }
  };
  return {
    start(pet) {
      key = `uminoco:first-steps:${pet.id}`;
      try {
        if (localStorage.getItem(key) === 'done') return;
      } catch {
        /* 保存禁止でも案内は使える。 */
      }
      step = 0;
      render();
    },
    action(kind) {
      if (root.hidden) return;
      if ((step === 0 && ['play', 'visit'].includes(kind)) || (step === 1 && kind === 'feed')) {
        step++;
        render();
      }
    },
  };
}
