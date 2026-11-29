// 明確な攻撃・差別・性的表現を対象にする。短い語は普通の名前への誤検出を避ける。
const BLOCKED_PHRASES = [
  '死ね',
  '死んで',
  '殺す',
  '殺せ',
  '自殺しろ',
  'ぶっころす',
  'ぶちころす',
  'れいぷ',
  '強姦',
  'ちんぽ',
  'まんこ',
  'fuck',
  'nigger',
  'nigga',
];
const BLOCKED_NAMES = [
  'しね',
  'ころす',
  'ころせ',
  'ちんこ',
  'うんこ',
  'うんち',
  'くそ',
  'ばか',
  'あほ',
  'きちがい',
  'おっぱい',
  'せっくす',
  'sex',
  'shit',
  'bitch',
  'cunt',
];

/** 画面と保存APIで共用する名前検査。許可時は空文字を返す。 */
export function petNameError(name) {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    [...name.trim()].length > 20 ||
    /[\p{Cc}\p{Cf}]/u.test(name)
  )
    return '名前は1〜20文字で、見えない制御文字を使わずに入力してください。';
  const normalized = name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (letter) => String.fromCharCode(letter.charCodeAt(0) - 0x60))
    .replace(/[\p{Z}\p{P}\p{S}]/gu, '');
  if (!normalized) return '文字を含む名前を入力してください。';
  if (
    BLOCKED_NAMES.includes(normalized) ||
    BLOCKED_PHRASES.some((word) => normalized.includes(word))
  )
    return 'この名前は使えません。みんなが安心して見られる名前にしてください。';
  return '';
}
