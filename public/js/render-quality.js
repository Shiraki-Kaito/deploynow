/** 小さい画面ではモデルを間引かず、描画バッファと影の解像度を抑える。 */
export function renderQuality(width, height, pixelRatio = 1, coarsePointer = false) {
  const compact = coarsePointer || Math.min(width, height) <= 650;
  return {
    // 実機全種の最適値ではなく、視認性と負荷を両立する初期調整値。
    pixelRatio: Math.min(Math.max(1, pixelRatio || 1), compact ? 1.35 : 1.8),
    shadowSize: compact ? 1024 : 2048,
  };
}
