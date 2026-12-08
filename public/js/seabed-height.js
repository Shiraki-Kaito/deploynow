import { TANK_FLOOR } from './tank-layout.js';
const FLAT_HALF_WIDTH = 4.2;
const FLAT_HALF_LENGTH = 4;
const FLAT_CENTER_Z = -1.7;
const DUNE_BLEND_WIDTH = 2;
const DUNE_AMPLITUDE_X = 0.12;
const DUNE_AMPLITUDE_Z = 0.17;

/** 水槽の中央は水平、沖側は砂丘。床の生成と自然物の接地で同じ高さを使う。 */
export function seabedHeight(x, z) {
  const outside = Math.max(
    0,
    Math.abs(x) - FLAT_HALF_WIDTH,
    Math.abs(z - FLAT_CENTER_Z) - FLAT_HALF_LENGTH,
  );
  const blend = Math.min(1, outside / DUNE_BLEND_WIDTH);
  const dunes =
    Math.sin(x * 0.7 + z * 0.3) * DUNE_AMPLITUDE_X + Math.sin(z * 0.65) * DUNE_AMPLITUDE_Z;
  return TANK_FLOOR + dunes * blend * blend * (3 - 2 * blend);
}

// 接地影の四隅も同じ砂丘へ沿わせる。CPUとGPUで寸法・振幅を共有する。
export const seabedHeightShader = `
float seabedHeight(vec2 p) {
  float outside=max(0.,max(abs(p.x)-${FLAT_HALF_WIDTH.toFixed(3)},abs(p.y-(${FLAT_CENTER_Z.toFixed(3)}))-${FLAT_HALF_LENGTH.toFixed(3)}));
  float blend=clamp(outside/${DUNE_BLEND_WIDTH.toFixed(3)},0.,1.);
  float dunes=sin(p.x*.7+p.y*.3)*${DUNE_AMPLITUDE_X.toFixed(3)}+sin(p.y*.65)*${DUNE_AMPLITUDE_Z.toFixed(3)};
  return ${TANK_FLOOR.toFixed(3)}+dunes*blend*blend*(3.-2.*blend);
}`;
