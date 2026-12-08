/** 魚の位置に追従する、数を制限した短いハート演出。保存処理は持たない。 */
export function createAffection() {
  const root = document.createElement('div');
  root.className = 'pet-affection';
  root.setAttribute('aria-hidden', 'true');
  document.body.append(root);
  let lastShown = -Infinity;
  return {
    show() {
      if (performance.now() - lastShown < 700) return;
      lastShown = performance.now();
      while (root.children.length > 3) root.firstElementChild.remove();
      for (let i = 0; i < 3; i++) {
        const heart = document.createElement('span');
        heart.textContent = '♥';
        heart.style.setProperty('--heart-x', `${(i - 1) * 28}px`);
        heart.style.setProperty('--heart-delay', `${i * 90}ms`);
        heart.addEventListener('animationend', () => heart.remove(), { once: true });
        root.append(heart);
      }
    },
    update(point, visible) {
      if (!root.childElementCount) return;
      root.hidden = !visible || point.z < -1 || point.z > 1;
      root.style.left = `${Math.max(24, Math.min(innerWidth - 24, ((point.x + 1) * innerWidth) / 2))}px`;
      root.style.top = `${Math.max(70, Math.min(innerHeight - 50, ((1 - point.y) * innerHeight) / 2 - 25))}px`;
    },
  };
}
