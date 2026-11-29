// 右向きの小さなドット絵。モデルの体形・ひれ・模様を地図用に簡略化する。
const colors = {
  aji: '#a8c1b9',
  seabass: '#9cb5b0',
  saba: '#608f9f',
  tachiuo: '#cad8e3',
  sawara: '#829f9a',
  kamasu: '#b4bfa1',
  buri: '#869e86',
  hiramasa: '#acb26e',
  magochi: '#a59a7c',
  katakuchi: '#90b8cf',
  isaki: '#b0a98a',
  isaki_young: '#c5af67',
  great_white: '#718b9d',
  reef_shark: '#8da9ad',
  hammerhead: '#749b98',
  madai: '#ed9c9a',
  kasago: '#cf8461',
  mebaru: '#b79768',
  shibudai: '#e5b982',
  kurodai: '#89999b',
  kihada: '#c9be53',
  onagagure: '#6279ae',
  kuchibuto: '#768a96',
  jellyfish: '#c8b8f1',
  zebra_shark: '#c0a675',
  whale_shark: '#6599ac',
  manta: '#627c96',
  humpback: '#70899b',
};
export function markerPixels(pet, frame = 0) {
  const id = pet.species;
  const shark = ['great_white', 'reef_shark', 'hammerhead', 'whale_shark', 'zebra_shark'].includes(
    id,
  );
  const long = ['tachiuo', 'kamasu', 'sawara', 'katakuchi', 'zebra_shark'].includes(id);
  const body = pet.tint > 0.1 ? pet.color : colors[id] || '#9bbdc7';
  const pixels = [];
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 32; x++) {
      let filled = false;
      if (id === 'jellyfish') {
        filled =
          ((x - 16) ** 2 / 81 + (y - 10) ** 2 / 49 < 1 && y <= 12) ||
          (y > 12 &&
            y < 22 &&
            [10, 14, 18, 22].some((a) => x === a + Math.round(Math.sin(y * 0.7 + frame))));
      } else if (id === 'manta') {
        filled =
          Math.abs(y - 12) < Math.max(0, 10 - Math.abs(x - 19) * 1.6) ||
          (x > 3 && x < 20 && Math.abs(y - 12) < 1);
      } else {
        const height = long ? 2.3 : shark ? 3.4 : id === 'humpback' ? 4.7 : 4.1;
        filled = (x - 18) ** 2 / 110 + (y - 12) ** 2 / (height * height) < 1;
        // 尾の先を交互にずらし、地図の上でもひと泳ぎ。
        const tailY = 12 + (frame % 2 ? 1 : -1);
        filled ||= x >= 3 && x < 10 && Math.abs(y - tailY) < (10 - x) * 0.9;
        filled ||= x > 13 && x < 20 && y < 12 && y > 4 + Math.abs(x - 17) * 1.4;
        filled ||= x > 16 && x < 22 && y > 12 && y < 19 - Math.abs(x - 18);
        if (id === 'hammerhead') filled ||= x >= 25 && x <= 27 && y >= 6 && y <= 18;
      }
      if (!filled) continue;
      let color = y >= 13 ? '#d9eeeb' : body;
      if ((id === 'whale_shark' || pet.pattern === 'spots') && x % 4 === 0 && y % 3 === 0)
        color = '#e7f7e9';
      if (pet.pattern === 'stripes' && x % 5 === 0) color = pet.patternColor || '#638392';
      if ((id === 'reef_shark' && y < 7) || (id === 'zebra_shark' && (x * 3 + y) % 7 === 0))
        color = '#364d59';
      if (x === (id === 'jellyfish' ? -1 : id === 'manta' ? 23 : 25) && y === 11) color = '#102e42';
      pixels.push({ x, y, color });
    }
  return pixels;
}
export function paintFishMarker(canvas, pet, frame = 0) {
  canvas.width = 32;
  canvas.height = 24;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, 32, 24);
  for (const pixel of markerPixels(pet, frame)) {
    context.fillStyle = pixel.color;
    context.fillRect(pixel.x, pixel.y, 1, 1);
  }
}
