/** 一指の横移動を前後の選択へ変換し、縦移動と二本指を除外する。 */
export function createSwipeGesture(minDistance = 40, horizontalRatio = 1.3) {
  const pointers = new Set();
  let start = null;
  return {
    begin(event) {
      if (event.button !== 0) return false;
      pointers.add(event.pointerId);
      start =
        pointers.size === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
      return true;
    },
    finish(event) {
      pointers.delete(event.pointerId);
      const candidate = start;
      start = null;
      if (!candidate || candidate.id !== event.pointerId) return 0;
      const dx = event.clientX - candidate.x;
      const dy = event.clientY - candidate.y;
      return Math.abs(dx) > minDistance && Math.abs(dx) > Math.abs(dy) * horizontalRatio
        ? dx < 0
          ? 1
          : -1
        : 0;
    },
    cancel(event) {
      pointers.delete(event.pointerId);
      start = null;
    },
    reset() {
      pointers.clear();
      start = null;
    },
  };
}
