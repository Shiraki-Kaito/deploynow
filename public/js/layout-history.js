// 一回のドラッグ・スライダー操作を一手として保存する。通信と表示は持たない。
export function createLayoutHistory(limit = 40) {
  let past = [],
    future = [];
  return {
    reset() {
      past = [];
      future = [];
    },
    remember(value) {
      past.push(structuredClone(value));
      if (past.length > limit) past.shift();
      future = [];
    },
    undo(current) {
      if (!past.length) return null;
      future.push(structuredClone(current));
      return past.pop();
    },
    redo(current) {
      if (!future.length) return null;
      past.push(structuredClone(current));
      return future.pop();
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
  };
}
