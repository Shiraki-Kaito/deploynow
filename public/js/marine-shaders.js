// 元画像にない腹面と、魚の尾振りとは異なる翼・傘の変形を補う。
// 値は同じ照明の比較画面で調整したゲーム用の比率。
export const MARINE_SURFACE_HEAD = `
uniform float uMarineKind, uLen;
`;

export const MARINE_SURFACE = `
if (uMarineKind > 1.5 && uMarineKind < 2.5 && vModel.y < 0.0) {
  vec2 p = vModel.xz / uLen;
  float edge = smoothstep(0.32, 0.61, abs(p.y));
  float detail = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 belly = vec3(0.66, 0.69, 0.68) * (0.88 + 0.12 * detail);
  float gills = 0.0;
  for (int i = 0; i < 5; i++) {
    float gx = 0.25 - float(i) * 0.034;
    float line = 1.0 - smoothstep(0.002, 0.006, abs(p.x - gx + 0.13 * abs(p.y)));
    gills = max(gills, line * smoothstep(0.035, 0.055, abs(p.y)) * (1.0 - smoothstep(0.12, 0.16, abs(p.y))));
  }
  // 背中の白い肩模様を腹へ転写せず、細部だけを淡く残す。
  diffuseColor.rgb = mix(belly, vec3(0.045, 0.055, 0.06), max(edge * 0.8, gills * 0.7));
}
if (uMarineKind > 2.5) {
  float radius = length(vModel.xz) / uLen;
  float bell = smoothstep(-0.015, 0.005, vModel.y / uLen);
  float rim = smoothstep(0.35, 0.49, radius);
  // 元画像の傘の外側に残る暗い背景を透明化する。
  float photoLight = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.a *= smoothstep(0.018, 0.09, photoLight) * mix(0.88, mix(0.55, 0.95, rim), bell);
}
`;

export const MARINE_DEFORM = `
if (uMarineKind > 1.5 && uMarineKind < 2.5) {
  // 胴を固定し、翼の付け根から先端へ遅れてしなる。魚用の横振りは上書きする。
  float span = abs(position.z) / uLen;
  float wing = max(0.0, span - 0.045);
  float phase = 6.2831853 * (cyc - fs * 0.10 - wing * 0.28);
  float strength = 0.34 + 0.18 * clamp(amp, 0.0, 1.0);
  float lift = pow(wing, 1.5) * strength;
  fishP = position;
  fishP.y += uLen * lift * sin(phase);
  fishP.z += 0.12 * bend * bx * bx;
  float slope = sign(position.z) * strength * (1.5 * sqrt(wing) * sin(phase) - pow(wing, 1.5) * 1.759292 * cos(phase));
  objectNormal = normalize(vec3(normal.x, normal.y, normal.z - slope * normal.y));
  float cephalic = smoothstep(0.25, 0.46, position.x / uLen);
  fishP.y += cephalic * uLen * 0.006 * sin(6.2831853 * cyc - 0.8);
}
if (uMarineKind > 2.5) {
  // 短い収縮とゆっくりした復元。傘の縁を動かし、口腕へ位相を遅らせる。
  float wave = 0.5 - 0.5 * cos(6.2831853 * cyc);
  float pulse = wave * wave;
  float bell = smoothstep(-0.012 * uLen, 0.0, position.y);
  float rim = clamp(length(position.xz) / (0.5 * uLen), 0.0, 1.0);
  float contraction = (0.09 + 0.07 * clamp(amp, 0.0, 1.0)) * pulse;
  float radial = 1.0 - contraction * bell * (0.35 + 0.65 * rim * rim);
  fishP.xz = position.xz * radial;
  fishP.y = position.y * (1.0 + 0.12 * pulse * bell) - uLen * 0.018 * pulse * rim * rim * bell;
  float arm = clamp(-position.y / uLen, 0.0, 1.0);
  float armPhase = 6.2831853 * cyc - arm * 4.5;
  fishP.x += arm * uLen * 0.027 * sin(armPhase);
  fishP.z += arm * uLen * 0.022 * cos(armPhase - 0.6);
  objectNormal = normalize(vec3(normal.x / radial, normal.y / (1.0 + 0.12 * pulse * bell), normal.z / radial));
}
`;
