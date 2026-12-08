import { SEA_GUIDES } from './voyage.js';
import { DISCOVERIES, companionTraits, souvenirDecorationId } from './memory-catalog.js';

/** 保存済みの発見・出会い・育成を、便りと長期のアルバムへまとめる。 */
export function createMemoryUI({ getState, request, accept }) {
  const root = document.getElementById('memory-album');
  const notice = document.getElementById('memory-notice');
  let busy = false;
  let renderedKey = '';
  let visitRecorded = false;
  const node = (tag, text, className) => {
    const item = document.createElement(tag);
    item.textContent = text;
    if (className) item.className = className;
    return item;
  };
  async function save(action, data) {
    if (busy) return;
    busy = true;
    notice.textContent = '思い出を保存しています…';
    try {
      const pet = getState().pet;
      await accept(
        await request(action, action === 'home' ? 'PATCH' : 'POST', {
          revision: pet.revision,
          ...data,
        }),
      );
      notice.textContent =
        action === 'home'
          ? '水槽の奥に飾りました。「水槽を整える」で位置・大きさ・向きを変えられます。'
          : '思い出を覚えました。今日も会いに来てくれてありがとう。';
    } catch (error) {
      notice.textContent = `保存できませんでした：${error.message} もう一度お試しください。`;
      if (error.status === 409) {
        try {
          await accept(await request('me'));
        } catch {
          notice.textContent += ' 海への再接続が必要です。';
        }
      }
    } finally {
      busy = false;
    }
  }
  function render() {
    const pet = getState()?.pet;
    if (!pet?.memories) return;
    const memory = pet.memories;
    const key = JSON.stringify([
      memory,
      pet.home.decorations,
      pet.care,
      pet.species,
      pet.name,
      pet.color,
      pet.pattern,
      pet.tint,
      pet.patternColor,
      pet.patternStrength,
    ]);
    if (key === renderedKey) return;
    renderedKey = key;
    const open = new Set(
      [...root.querySelectorAll('details[open]')].map((item) => item.dataset.book),
    );
    root.replaceChildren();
    const unread = memory.letters.filter((letter) => letter.at > memory.readAt);
    document.getElementById('nav-history').textContent = unread.length
      ? `≈ 旅の記録 (${unread.length})`
      : '≈ 旅の記録';
    document
      .getElementById('nav-history')
      .setAttribute(
        'aria-label',
        unread.length ? `旅の記録・新しい便り${unread.length}通` : '旅の記録',
      );
    const book = (id, title, expanded = false) => {
      const details = node('details', '', 'memory-book');
      details.dataset.book = id;
      details.open = open.has(id) || expanded;
      details.append(node('summary', title));
      root.append(details);
      return details;
    };
    const letters = book(
      'letters',
      `貝がらの旅だより · ${unread.length}通の未読`,
      unread.length > 0,
    );
    letters.append(
      node(
        'p',
        '実際に保存された旅の出来事です。写真は撮影記録ではなく海域のイメージです。',
        'note',
      ),
    );
    for (const letter of memory.letters) {
      const card = node('article', '', 'letter-card');
      card.append(
        node('time', new Date(letter.at).toLocaleString('ja-JP')),
        node('p', letter.text),
      );
      letters.append(card);
    }
    if (!memory.letters.length)
      letters.append(
        node(
          'p',
          '旅先で10分探検すると、初めての発見が便りになります。仲間との出会いや再会も届きます。',
        ),
      );
    if (unread.length) {
      const read = node('button', '旅だよりを受け取る ♥');
      read.onclick = () => save('memory', { kind: 'letter' });
      letters.append(read);
    }
    const discoveries = Object.entries(memory.seas).filter(([, value]) => value.discoveredAt);
    const album = book('discoveries', `海の宝箱 · ${discoveries.length}海の発見`);
    album.append(
      node(
        'p',
        '水槽に置ける記念の飾り。集めた海の思い出は、直近のログが消えても残ります。',
        'note',
      ),
    );
    const grid = node('div', '', 'memory-grid');
    const extraSeas = Object.entries(memory.seas)
      .filter(([id]) => !SEA_GUIDES.some((sea) => sea.id === id))
      .map(([id, value]) => ({ id, name: value.name, biome: value.biome }));
    for (const sea of [...SEA_GUIDES, ...extraSeas]) {
      const found = memory.seas[sea.id]?.discoveredAt;
      const gift = DISCOVERIES[sea.biome] || DISCOVERIES.blue;
      const card = node('article', '', 'discovery-card');
      card.append(node('strong', `${found ? '✧' : '○'} ${sea.name}`), node('p', gift.name));
      card.append(
        node(
          'small',
          found
            ? `初めての発見 ${new Date(found).toLocaleDateString('ja-JP')}`
            : 'この海に滞在して発見しよう',
        ),
      );
      if (found) {
        const placed = pet.home.decorations?.some(
          (item) => item.id === souvenirDecorationId(sea.id),
        );
        const button = node('button', placed ? '水槽に飾っています' : '水槽に飾る');
        button.disabled = placed;
        button.onclick = () => save('home', { souvenir: sea.id });
        card.append(button);
      }
      grid.append(card);
    }
    album.append(grid);
    const friends = book('friends', `また会いたい仲間 · ${Object.keys(memory.friends).length}匹`);
    for (const friend of Object.values(memory.friends))
      friends.append(
        node(
          'p',
          `${friend.name} · ${friend.count}日の出会い · 最初は${new Date(friend.firstAt).toLocaleDateString('ja-JP')}`,
        ),
      );
    if (!Object.keys(memory.friends).length)
      friends.append(
        node(
          'p',
          '同じ海を旅する、ほかの人のペットと出会うと残ります。再会した仲間は短い間、並んで泳ぎます。',
        ),
      );
    const growing = book('growth', 'うちの子の成長と思い出');
    growing.append(
      node(
        'p',
        `${companionTraits(pet.id).personality} · ${pet.care.bond} · 一緒にお世話した${pet.care.daysTogether}日`,
      ),
    );
    for (const [id, label] of [
      ['birth', 'お迎え'],
      ['growing', '成長中へ'],
      ['adult', 'おとなへ'],
    ])
      if (memory.milestones[id])
        growing.append(
          node(
            'p',
            `${label} · ${new Date(memory.milestones[id]).toLocaleDateString('ja-JP')}${memory.observedMilestones?.[id] ? '（移行後に確認した日）' : ''}`,
          ),
        );
    const compare = node('button', 'こどもと今の姿を並べて見る');
    const portraits = node('div', '', 'growth-portraits');
    compare.onclick = async () => {
      compare.disabled = true;
      try {
        const { renderGrowthPortraits } = await import('./growth-portraits.js');
        await renderGrowthPortraits(portraits, pet);
      } catch {
        portraits.textContent = '姿を読み込めませんでした。もう一度お試しください。';
        compare.disabled = false;
      }
    };
    growing.append(
      compare,
      portraits,
      node('p', '現在の色・模様で同じ向きから再現した比較です。過去の写真ではありません。', 'note'),
    );
    const goals = book('goals', 'おとなになっても続く、次の楽しみ');
    const reunions = Object.values(memory.friends).filter((friend) => friend.count > 1).length;
    for (const [label, count, target] of [
      [
        '16の代表海域を探検',
        discoveries.filter(([id]) => SEA_GUIDES.some((sea) => sea.id === id)).length,
        SEA_GUIDES.length,
      ],
      ['仲間との再会', reunions, 3],
      ['一緒に過ごす日', pet.care.daysTogether, 60],
    ]) {
      goals.append(
        node('p', `${count >= target ? '✧ 達成' : '≈'} ${label} · ${count} / ${target}`),
      );
      const progress = node('progress', '');
      progress.max = target;
      progress.value = Math.min(count, target);
      goals.append(progress);
    }
    goals.append(
      node('p', '期限や連続ログインはありません。休んでも思い出やきずなは減りません。', 'note'),
    );
    const metrics = book('metrics', '一緒に過ごした足あと');
    metrics.append(
      node(
        'p',
        `会いに来た日 ${memory.metrics.visit?.days || 0}日 · 翌日も戻った回数 ${memory.metrics.visit?.nextDayReturns || 0}回 · お土産を飾った日 ${memory.metrics.souvenir?.days || 0}日 · 便りを受け取った日 ${memory.metrics.letter?.days || 0}日 · アルバムを開いた日 ${memory.metrics.album?.days || 0}日`,
      ),
      node(
        'p',
        'このペットの保存データ内だけに残します。外部のアクセス解析には送信しません。',
        'note',
      ),
    );
  }
  return {
    render,
    isBusy: () => busy,
    opened: () => save('memory', { kind: 'album' }),
    visited: () => {
      if (!visitRecorded) {
        visitRecorded = true;
        return save('memory', { kind: 'visit' });
      }
    },
  };
}
