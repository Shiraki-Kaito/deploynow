/** ブラウザバーで隠れた領域を、固定UIと海の描画から除く。 */
export function viewportBounds(width, height, visual) {
  if (!visual || Math.abs((visual.scale ?? 1) - 1) > 0.01)
    return { width, height, right: 0, bottom: 0 };
  const visibleWidth = Math.min(width, Math.max(1, visual.width));
  const visibleHeight = Math.min(height, Math.max(1, visual.height));
  return {
    width: visibleWidth,
    height: visibleHeight,
    right: Math.max(0, width - visibleWidth - (visual.offsetLeft || 0)),
    bottom: Math.max(0, height - visibleHeight - (visual.offsetTop || 0)),
  };
}

export function installViewportSizing() {
  let pending = 0,
    previous = '';
  const update = () => {
    pending = 0;
    // ピンチズームはブラウザに任せ、拡大中にUIを縮めて追いかけない。
    if (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > 0.01) return;
    const bounds = viewportBounds(window.innerWidth, window.innerHeight, window.visualViewport);
    const key = JSON.stringify(bounds);
    if (key === previous) return;
    previous = key;
    for (const [name, value] of Object.entries(bounds))
      document.documentElement.style.setProperty(`--viewport-${name}`, `${value}px`);
    window.dispatchEvent(new Event('ocean-viewport-resize'));
  };
  const schedule = () => {
    if (!pending) pending = requestAnimationFrame(update);
  };
  window.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  update();
  return () => {
    cancelAnimationFrame(pending);
    window.removeEventListener('resize', schedule);
    window.visualViewport?.removeEventListener('resize', schedule);
    window.visualViewport?.removeEventListener('scroll', schedule);
  };
}
