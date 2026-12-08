import { SEA_PLACES, positionOnJourney, seaDescription, currentAt, distanceKm } from './world.js';

// 海域をイメージしたゲームの景色。実際の海底地形・生息分布の再現ではない。
const descriptions = {
  okinawa: ['光のサンゴ庭園', '白い砂と枝サンゴの間へ。浅瀬に差し込む光が、泳ぐ背中を照らします。'],
  palau: ['青緑の迷路', 'サンゴの群落が点在する青緑の海。岩の向こうから仲間が現れるかも。'],
  coral: ['果てしないサンゴ礁', '桃色と金色のサンゴが続く明るい海。広い砂の道をのびのび泳ぎます。'],
  hawaii: ['深い青と溶岩の道', '黒い岩と澄んだ青のコントラスト。外洋の広がりを感じる旅へ。'],
  galapagos: ['潮の交わる海', 'ごつごつした岩場から青い外洋へ。流れに揺れる粒子を眺めてみよう。'],
  patagonia: ['静かな南の岩礁', '青灰色の水と低い岩の尾根。やわらかな光の下を静かに進みます。'],
  cape: ['ゆらめく海の森', '高く伸びた海藻が、緑色の光を揺らす海。森の縁を巡ってみよう。'],
  maldives: ['白砂のラグーン', '明るい砂と小さなサンゴの島。淡いターコイズの海に包まれます。'],
  caribbean: ['珊瑚色の散歩道', '暖かな色のサンゴと透明な水。光の模様を追いかけるように泳ごう。'],
  azores: ['大西洋の青い窓', '遠くの岩影が青に溶ける、開放的な外洋。うちの子をゆったり眺める旅。'],
  norway: ['北の岩壁', '冷たい青の水と暗い岩礁。小さな浮遊物が星のように光ります。'],
  arctic: ['氷の天井', '頭上の氷を通した青白い光。静かな氷の下をふわりと巡ります。'],
  southern: ['南の氷の回廊', '大きな氷影と淡い海底。世界の南へ、ひんやりした色の旅を。'],
  tasman: ['海藻の回廊', '深い緑の海藻と岩が並ぶ道。ゆらゆら動く葉の向こうに広い海が続きます。'],
  bering: ['北の薄明かり', '灰青色の海と低い岩棚。遠くへ溶ける光を眺めながら泳ぎます。'],
  sargasso: ['漂う金色の森', '青い外洋に金色の海藻を散りばめた景色。穏やかな流れに身を任せて。'],
};
export const SEA_PHOTOS = {
  blue: {
    src: '/seas/blue.jpg',
    credit: 'Sarah Lee / Unsplash License',
    url: 'https://unsplash.com/photos/photography-of-blue-water-QURU8IY-RaI',
    caption: '外洋の海中イメージ（ハワイ・コナ）',
  },
  cold: {
    src: '/seas/cold.jpg',
    credit: 'USGS · Public Domain',
    url: 'https://www.usgs.gov/media/images/massachusetts-seafloor',
    caption: '岩礁の海中イメージ（マサチューセッツ沖）',
  },
  reef: {
    src: '/seas/reef.jpg',
    credit: 'Curt Storlazzi / USGS · Public Domain',
    url: 'https://www.usgs.gov/media/images/coral-reef-1',
    caption: 'サンゴ礁の海中イメージ',
  },
  kelp: {
    src: '/seas/kelp.jpg',
    credit: 'USGS · Public Domain',
    url: 'https://www.usgs.gov/media/images/diver-kelp',
    caption: '海藻の森の海中イメージ',
  },
  polar: {
    src: '/seas/ice.jpg',
    credit: 'Shawn Cimilluca / NOAA・PMEL',
    url: 'https://www.pmel.noaa.gov/foci/visualizations/FOCI_undericeimages.html',
    caption: '氷の下の海中イメージ（ベーリング海）',
  },
};
export function seaGuide(place) {
  const [title, description] = descriptions[place.id] || [
    'つながる世界の海',
    '流れと光の色が変わる、うちの子だけの旅。',
  ];
  const photo = SEA_PHOTOS[place.biome] || SEA_PHOTOS[place.biome === 'cold' ? 'polar' : 'reef'];
  return { ...place, title, description, photo };
}
export const SEA_GUIDES = SEA_PLACES.map(seaGuide);
export function voyageEnvironment(pet, now) {
  const point = positionOnJourney(pet.journey, now);
  return { sea: seaDescription(point), current: currentAt(point), point };
}
const wildSpecies = {
  reef: ['shibudai', 'reef_shark'],
  blue: ['kihada', 'manta'],
  kelp: ['mebaru', 'seabass'],
  cold: ['saba', 'humpback'],
  polar: ['jellyfish', 'humpback'],
};
/** 実ユーザーの名前を保ち、野生の生きものには名前を割り当てない。 */
export function voyageNeighbors(neighbors, biome) {
  return [
    ...neighbors
      .filter((pet) => pet.phase !== 'home')
      .slice(0, 4)
      .map((pet) => ({ ...pet, wild: false })),
    ...(wildSpecies[biome] || wildSpecies.blue).map((species, index) => ({
      id: `wild-${biome}-${index}`,
      species,
      wild: true,
      size: 0.8,
      color: '#ffffff',
      tint: 0,
      pattern: 'natural',
      patternColor: '#ffffff',
      patternStrength: 0,
    })),
  ];
}

/** 円の接線を視野内へ収める距離。縦長・横長のどちらも小さい画角で決める。 */
export function globeFitDistance(fovDegrees, aspect) {
  const vertical = (fovDegrees * Math.PI) / 360;
  const halfAngle = Math.min(vertical, Math.atan(Math.tan(vertical) * Math.max(0.01, aspect)));
  return 1.08 / Math.sin(halfAngle);
}

/** 選択地点への出発操作の表示。保存済みの旅を正として再表示や再読込にも対応する。 */
export function departureState(pet, point, pending = false) {
  if (pending) return { disabled: true, label: '行き先を設定しています…' };
  const headingThere =
    ['outbound', 'visiting'].includes(pet.phase) &&
    point &&
    distanceKm(point, pet.journey.points.at(-1)) < 1;
  return {
    disabled: !!headingThere,
    label: headingThere
      ? pet.phase === 'visiting'
        ? '✓ この海を探検しています'
        : '✓ この海へ向かっています'
      : 'この海へ遊びに行く',
  };
}
