import { SEA_GUIDES } from './voyage.js';

const EVENT_LABELS = {
  birth: '旅のはじまり',
  departure: '出航',
  arrival: '到着',
  home: 'ホームへ',
  encounter: '海の出会い',
  discovery: '海の発見',
  exploration: '旅先の探検',
};
export function historyOverview(events) {
  const arrivals = events.filter((event) => event.type === 'arrival');
  const visited = SEA_GUIDES.filter((sea) =>
    arrivals.some((event) => event.text.includes(sea.name)),
  );
  return {
    visited,
    arrivals: arrivals.length,
    encounters: events.filter((event) => event.type === 'encounter').length,
  };
}

/** 保存された旅の記録を、海のスタンプ・日付・出来事で見返す。 */
export function createTravelJournal(container, summary, filters) {
  let events = [],
    filter = 'all';
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function render() {
    container.replaceChildren();
    const shown = events.filter((event) => filter === 'all' || event.type === filter);
    let lastDay = '';
    for (const event of shown) {
      const date = new Date(event.at);
      const day = date.toLocaleDateString('ja-JP', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      if (day !== lastDay) {
        container.append(element('h2', day, 'journal-day'));
        lastDay = day;
      }
      const card = element('article', '', 'memory-card');
      card.dataset.kind = event.type;
      const sea = SEA_GUIDES.find((sea) => event.text.includes(sea.name));
      if (sea && event.type === 'arrival') {
        const image = document.createElement('img');
        image.src = sea.photo.src;
        image.alt = sea.photo.caption;
        image.loading = 'lazy';
        card.append(image);
        const credit = element('a', `写真：${sea.photo.credit}`, 'photo-credit');
        credit.href = sea.photo.url;
        credit.target = '_blank';
        credit.rel = 'noopener noreferrer';
        card.append(credit);
      }
      card.append(
        element('span', EVENT_LABELS[event.type] || '旅', 'memory-type'),
        element('p', event.text),
      );
      const time = element(
        'time',
        date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }),
      );
      time.dateTime = date.toISOString();
      card.append(time);
      container.append(card);
    }
    if (!shown.length)
      container.append(
        element('p', 'これから増えていく、海の思い出。次の旅を楽しみに。', 'journal-empty'),
      );
    for (const button of filters.children)
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
  for (const [key, label] of [
    ['all', 'すべて'],
    ['arrival', '訪れた海'],
    ['encounter', '出会い'],
  ]) {
    const button = element('button', label);
    button.dataset.filter = key;
    button.onclick = () => {
      filter = key;
      render();
    };
    filters.append(button);
  }
  return {
    update(value, memory) {
      events = [...value].sort((a, b) => b.at - a.at);
      const overview = historyOverview(events);
      if (memory) {
        overview.visited = SEA_GUIDES.filter((sea) => memory.seas[sea.id]);
        overview.encounters = Object.values(memory.friends).reduce(
          (sum, friend) => sum + friend.count,
          0,
        );
      }
      const wasOpen = summary.querySelector('details')?.open;
      summary.replaceChildren();
      const counts = element('div', '', 'journal-counts');
      counts.append(
        element('strong', `${overview.visited.length} 海のスタンプ`),
        element('strong', `${overview.encounters} 回の出会い`),
      );
      summary.append(
        counts,
        element('p', 'スタンプと出会いはずっと保存。下の詳しい航海日誌は直近100件です。', 'note'),
      );
      const stamps = element('div', '', 'sea-stamps');
      for (const sea of overview.visited) stamps.append(element('span', `⚓ ${sea.name}`));
      if (!overview.visited.length)
        stamps.append(element('span', '最初の到着で、海のスタンプが増えます'));
      const book = document.createElement('details');
      book.className = 'stamp-book';
      book.open = wasOpen ?? overview.visited.length <= 4;
      book.append(
        element('summary', `訪れた海のスタンプを見る（${overview.visited.length}）`),
        stamps,
      );
      summary.append(book);
      render();
    },
  };
}
