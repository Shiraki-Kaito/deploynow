/** 一指の短い移動だけをタップとみなし、ドラッグとピンチを魚への入力から除く。 */
export function createTapGesture(maxDistance = 8) {
  const pointers = new Set();
  let start = null;
  return {
    begin(event) {
      pointers.add(event.pointerId);
      start =
        pointers.size === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    },
    move(event) {
      if (
        start?.id === event.pointerId &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > maxDistance
      )
        start = null;
    },
    finish(event) {
      pointers.delete(event.pointerId);
      const candidate = start;
      start = null;
      return (
        !!candidate &&
        candidate.id === event.pointerId &&
        Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) <= maxDistance
      );
    },
    cancel(event) {
      pointers.delete(event.pointerId);
      start = null;
    },
  };
}
