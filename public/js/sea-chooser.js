import { DISCOVERIES } from './memory-catalog.js';
import { seaGuide } from './voyage.js';

/** 地球儀で選んだ海の写真・解説ダイアログを担当する。 */
export function createSeaChooser() {
  const preview = document.getElementById('destination-preview');
  const dialog = document.getElementById('sea-dialog');
  document.getElementById('close-sea').onclick = () => dialog.close();
  function content(place, compact = false) {
    const guide = seaGuide(place);
    const fragment = document.createDocumentFragment();
    const image = document.createElement('img');
    image.src = guide.photo.src;
    image.alt = guide.photo.caption;
    image.loading = 'lazy';
    image.width = 640;
    image.height = 360;
    const body = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = guide.name;
    const subtitle = document.createElement('span');
    subtitle.className = 'sea-card-subtitle';
    subtitle.textContent = guide.title;
    const description = document.createElement('p');
    description.textContent = `${guide.description} 到着後は約10分探検し、「${(DISCOVERIES[guide.biome] || DISCOVERIES.blue).name}」を思い出に残せます。`;
    const caption = document.createElement('small');
    caption.textContent = guide.photo.caption;
    body.append(title, subtitle, description, caption);
    fragment.append(image, body);
    if (compact) {
      const credit = document.createElement('a');
      credit.href = guide.photo.url;
      credit.target = '_blank';
      credit.rel = 'noopener noreferrer';
      credit.textContent = '写真：' + guide.photo.credit;
      credit.className = 'photo-credit';
      body.append(credit);
    }
    return fragment;
  }
  function select(place) {
    document.getElementById('sea-dialog-title').textContent = place.name;
    preview.replaceChildren(content(place, true));
    if (!dialog.open) dialog.showModal();
  }
  return { select };
}
