import { SPECIES_GUIDE } from './species-guide.js';

/** 遊び方と保存済みペットの紹介を表示し、作品の公開URLだけを共有する。 */
export function createOceanGuide({ getPet, species }) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('ocean-guide');
  function open() {
    const pet = getPet();
    const guide = pet && SPECIES_GUIDE[pet.species];
    $('companion-guide').hidden = !pet?.onboardingComplete || !guide;
    if (pet?.onboardingComplete && guide) {
      const kind = species.find((item) => item.id === pet.species);
      $('companion-guide-name').textContent = `${pet.name} · ${kind?.ja || pet.species}`;
      $('companion-guide-age').textContent = pet.growth
        ? `お迎えから${pet.growth.ageDays}日 · ${pet.growth.stage}`
        : '';
      $('companion-guide-look').textContent = guide.look;
      $('companion-guide-swim').textContent = `この海での泳ぎ：${guide.swim}`;
    }
    $('ocean-share-message').textContent = '';
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  $('open-ocean-guide').onclick = open;
  $('picker-guide').onclick = open;
  $('close-ocean-guide').onclick = () => dialog.close();
  $('copy-ocean-url').onclick = async () => {
    const input = $('ocean-share-url');
    try {
      await navigator.clipboard.writeText(input.value);
      $('ocean-share-message').textContent = '公開URLをコピーしました。';
    } catch {
      input.focus();
      input.select();
      input.setSelectionRange(0, input.value.length);
      $('ocean-share-message').textContent = 'URLを選択しました。長押しなどでコピーしてください。';
    }
  };
}
