import { SEA_GUIDES, seaGuide } from './voyage.js';

/** 写真・解説付きの海域選択と、選択中のプレビューを担当する。 */
export function createSeaChooser(onSelect) {
  const dialog = document.getElementById('sea-dialog');
  const grid = document.getElementById('sea-cards');
  const preview = document.getElementById('destination-preview');
  let selected = 'hawaii';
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
    description.textContent = guide.description;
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
  for (const guide of SEA_GUIDES) {
    const button = document.createElement('button');
    button.className = 'sea-card';
    button.dataset.sea = guide.id;
    button.setAttribute('aria-label', guide.name + 'を選ぶ');
    button.append(content(guide));
    button.onclick = () => {
      select(guide);
      onSelect(guide);
      dialog.close();
    };
    grid.append(button);
  }
  function select(place) {
    selected = place.id;
    preview.replaceChildren(content(place, true));
    for (const button of grid.children)
      button.setAttribute('aria-pressed', String(button.dataset.sea === selected));
  }
  document.getElementById('browse-seas').onclick = () => {
    dialog.showModal();
    grid
      .querySelector(`[data-sea="${CSS.escape(selected)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  };
  document.getElementById('close-seas').onclick = () => dialog.close();
  select(SEA_GUIDES.find((place) => place.id === selected));
  return { select };
}
