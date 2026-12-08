import { apiRequest } from './api-request.js';
import { createArrivalUI } from './arrival-ui.js';
import { createFirstSteps } from './first-steps.js';
import { installQuietUI } from './quiet-ui.js';
import { createConnectionUI } from './connection-ui.js';
import { installViewportSizing } from './viewport.js';
import { createMemoryUI } from './memory-ui.js';
import { seaGeography } from './sea-geography.js';
import { createOceanGuide } from './ocean-guide.js';
import { createCareUI } from './care-ui.js';
import { createRecoveryUI } from './recovery-ui.js';
import { seaTimeLabel } from './sea-light.js';
import { createTravelJournal } from './travel-journal.js';
import { petNameError } from './pet-name.js';
import { createHomeUI, homeEnvironment } from './home-ui.js';
import { createStateRefresher } from './state-refresh.js';
import { createOcean } from './ocean.js';
import { createSpeciesPicker } from './species-picker.js';
import { createGlobe } from './globe.js';
import { SPECIES } from './actors.js';
import { SEA_PLACES, seaDescription } from './world.js';
import { voyageEnvironment, voyageNeighbors, departureState } from './voyage.js';
import { createSeaChooser } from './sea-chooser.js';
installViewportSizing();

const $ = (id) => document.getElementById(id);
let state = null,
  ocean = null,
  globe = null,
  globePromise = null,
  selectedPoint = null,
  editing = false,
  screen = 'pet',
  choosing = false,
  observing = false,
  pickerPet = null;
const POLL_MS = 20000;
const firstSteps = createFirstSteps({ showWorld: () => showScreen('world') });
const arrivalUI = createArrivalUI({
  getState: () => state,
  showJournal: () => showScreen('history'),
});
const quietUI = installQuietUI({
  canRest: () => !!state && screen === 'pet' && !choosing && !editing && !observing,
});
const connectionUI = createConnectionUI({
  reconnect: async () => {
    if (state) {
      const before = state;
      const result = await request('me');
      if (state === before) await accept(result);
    } else await accept(await request('session', 'POST', {}));
  },
});
createOceanGuide({ getPet: () => state?.pet, species: SPECIES });
const careUI = createCareUI({
  getState: () => state,
  getOcean: () => ocean,
  request,
  accept,
  onReturn: () => {
    if (state?.pet.phase !== 'home') watchJourney();
  },
});
const memoryUI = createMemoryUI({ getState: () => state, request, accept });
let watchingJourney = false,
  environmentKey = '',
  neighborsKey = '';
function syncOcean(force = false) {
  if (!state || !ocean || $('tank-dialog').open || editing || choosing) return;
  if (state.pet.phase === 'home') watchingJourney = false;
  const travel = watchingJourney && state.pet.phase !== 'home';
  const now = state.serverTime + Date.now() - state.receivedAt;
  const environment = travel ? voyageEnvironment(state.pet, now) : homeEnvironment(state.pet);
  document.body.classList.toggle('journey-watching', travel);
  ocean.setTraveling(travel);
  const longitude = travel ? environment.point[0] : state.pet.home.point[0];
  ocean.setSeaTime(now, longitude);
  $('sea-time').textContent =
    seaTimeLabel(now, longitude) +
    (!travel && state.pet.home.light !== 'auto' ? ' · 水槽は固定照明' : '');
  const key = `${travel}:${environment.sea.id}:${environment.sea.biome}`;
  if (force || key !== environmentKey) {
    ocean.setEnvironment(environment);
    environmentKey = key;
  }
  const neighbors = travel ? voyageNeighbors(state.neighbors, environment.sea.biome) : [];
  const nextKey = JSON.stringify(neighbors);
  if (nextKey !== neighborsKey) {
    ocean.setNeighbors(neighbors);
    neighborsKey = nextKey;
  }
  $('travel-view-controls').hidden = !travel;
  $('watch-journey').hidden = state.pet.phase === 'home';
  $('watch-from-map').hidden = state.pet.phase === 'home';
  $('travel-location').textContent = environment.sea.name;
  $('look-surface').hidden = !seaGeography(environment.sea).ships;
  $('travel-current').textContent = travel
    ? `${seaTimeLabel(now, longitude)} / ${seaGeography(environment.sea).label} · 海域の水深約${seaGeography(environment.sea).depthMeters}m（演出） / ${environment.current.name} · ${environment.current.strength > 0.4 ? '流れに乗って' : 'ゆったり遊泳中'}`
    : '';
}
async function watchJourney() {
  if (!state || state.pet.phase === 'home') return;
  watchingJourney = true;
  syncOcean(true);
  await showScreen('pet');
  ocean.focusPet();
  updateJourney();
}
$('watch-journey').onclick = watchJourney;
$('watch-from-map').onclick = watchJourney;
$('back-to-tank').onclick = () => {
  watchingJourney = false;
  syncOcean(true);
  updateJourney();
};
$('travel-details-toggle').onclick = () => {
  const open = $('travel-view-controls').classList.toggle('details-open');
  $('travel-details-toggle').setAttribute('aria-expanded', String(open));
};
$('look-surface').onclick = () => {
  ocean.lookAtSurface();
  $('travel-view-controls').classList.remove('details-open');
  $('travel-details-toggle').setAttribute('aria-expanded', 'false');
};
$('travel-map').onclick = () => showScreen('world');
let selectedSeaId = 'hawaii';
let departing = false;
const seaChooser = createSeaChooser();
const homeUI = createHomeUI({
  getState: () => state,
  getOcean: () => ocean,
  request,
  accept,
  showWorld: async () => {
    await showScreen('world');
    globe?.focus();
  },
});
async function request(action, method = 'GET', data) {
  if (data && ['pet', 'home', 'destination', 'return', 'care', 'memory'].includes(action))
    data = { ...data, expectedPetId: state?.pet.id };
  return connectionUI.run(action, method, () => apiRequest(action, method, data));
}
function textElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}
function speciesName(id) {
  return SPECIES.find((item) => item.id === id)?.ja || '海の仲間';
}
const journal = createTravelJournal($('history-list'), $('journal-summary'), $('journal-filters'));
function updateHistory() {
  journal.update(state.pet.history, state.pet.memories);
  $('neighbors-list').replaceChildren();
  for (const pet of state.neighbors) {
    const card = document.createElement('article');
    card.className = 'neighbor-card';
    card.append(
      textElement('strong', pet.name),
      textElement('span', speciesName(pet.species) + ' · 約' + pet.distanceKm + 'km先'),
    );
    $('neighbors-list').append(card);
  }
  if (!state.neighbors.length)
    $('neighbors-list').append(
      textElement('p', 'いまは静かな海。誰かの旅と重なると、ここで出会えます。'),
    );
  $('nearby').textContent = state.neighbors.length
    ? `同じ海に ${state.neighbors.length} 匹の仲間`
    : 'いまは、静かな海';
}
async function accept(result) {
  if (state && state.pet.id !== result.pet.id) {
    location.reload();
    return;
  }
  state = result;
  state.receivedAt = Date.now();
  if (!ocean)
    ocean = createOcean($('ocean'), state.pet, (kind) => {
      careUI.record(kind);
      firstSteps.action(kind);
    });
  else if (!editing) await ocean.setPet(state.pet);
  syncOcean(true);
  globe?.update(state.pet, state.serverTime, state.neighbors);
  updateHistory();
  updateJourney();
  updateDepartureButton();
  careUI.render();
  memoryUI.render();
  arrivalUI.offer();
  memoryUI.visited();
  $('connection-status').textContent =
    state.storage === 'file' ? 'このパソコンの海 · ドラッグで見回す' : '旅は画面を閉じても続きます';
}
function updateJourney() {
  if (!state) return;
  const now = state.serverTime + Date.now() - state.receivedAt,
    journey = state.pet.journey;
  homeUI.render(now);
  syncOcean();
  const travel = ocean?.isTraveling();
  const sea = travel ? voyageEnvironment(state.pet, now).sea : null;
  $('location-name').textContent = sea ? sea.name : state.pet.home.name + 'の水槽';
  $('sea-title').textContent = sea ? sea.name : state.pet.home.name;
  $('sea-note-label').textContent = sea ? 'ON A JOURNEY / 旅先の海' : 'MY HOME / 水槽のある海';
  $('current-name').textContent = travel
    ? '同じ海を泳ぐ仲間と、広い海へ'
    : state.pet.phase === 'home'
      ? '水の中をタップすると反応します'
      : 'うちの子の帰りを待っています';
  $('destination-name').textContent =
    state.pet.phase === 'home'
      ? 'ホームでひと休み'
      : state.pet.phase === 'returning'
        ? '水槽へ帰っています'
        : journey.destination + (state.pet.phase === 'visiting' ? 'を探検中' : 'へ');
  const remaining = Math.max(0, journey.startedAt + journey.durationMs - now);
  $('journey-time').textContent = remaining
    ? `あと約 ${Math.ceil(remaining / 60000)} 分${state.pet.phase === 'home' ? 'でお出かけ' : state.pet.phase === 'returning' ? 'で帰宅' : state.pet.phase === 'visiting' ? '探検して帰路へ' : 'で到着'}`
    : '次の旅へ向かっています';
  $('journey-progress').value = Math.min(
    1,
    Math.max(0, (now - journey.startedAt) / journey.durationMs),
  );
}
async function connect() {
  $('retry').hidden = true;
  $('loading').classList.remove('hidden');
  $('loading').querySelector('span').textContent = 'うちの子の記録を読み込んでいます…';
  try {
    await accept(await request('session', 'POST', {}));
    if (!state.pet.onboardingComplete) openPicker(state.pet);
  } catch (error) {
    $('loading').querySelector('span').textContent = error.message;
    $('retry').hidden = false;
  }
}
$('retry').onclick = connect;
for (const item of SPECIES) $('species').add(new Option(item.ja, item.id));
function fillForm(pet) {
  $('name-input').value = pet.name;
  $('species').value = pet.species;
  $('size').value = pet.size;
  $('body-color').value = pet.color;
  $('tint').value = pet.tint;
  $('pattern').value = pet.pattern;
  $('pattern-color').value = pet.patternColor;
  $('pattern-strength').value = pet.patternStrength;
  describeSpecies();
}
function draft() {
  return {
    revision: state.pet.revision,
    name: $('name-input').value.trim(),
    species: $('species').value,
    size: Number($('size').value),
    color: $('body-color').value,
    tint: Number($('tint').value),
    pattern: $('pattern').value,
    patternColor: $('pattern-color').value,
    patternStrength: Number($('pattern-strength').value),
  };
}
function appearanceKey() {
  // 所有権やコード発行による版の更新は、見た目の未保存変更ではない。
  const { revision, ...appearance } = draft();
  return JSON.stringify(appearance);
}
function describeSpecies() {
  const item = SPECIES.find((item) => item.id === $('species').value);
  $('species-description').textContent =
    item?.description || 'もとの魚の質感を残しながら、色や模様を重ねられます。';
  $('size-value').textContent = Number($('size').value).toFixed(2) + ' ×';
}
function setChoosing(value) {
  choosing = value;
  document.body.dataset.choosing = String(value);
  for (const element of document.querySelectorAll(
    'header,.main-nav,.controls,.sea-note,.nearby-pill,footer,.home-panel,#away-card',
  ))
    element.inert = value;
  ocean.setBrowsing(value);
}
const picker = createSpeciesPicker(SPECIES, {
  async preview(id) {
    const success = await ocean.setPet({ ...pickerPet, species: id });
    if (success === false) throw new Error('model unavailable');
  },
  choose(id) {
    picker.close();
    setChoosing(false);
    openEditor({ ...pickerPet, species: id });
  },
  cancel() {
    picker.close();
    setChoosing(false);
    openEditor(pickerPet);
    preview();
  },
});
function openPicker(value) {
  if (!state) return;
  pickerPet = { ...value };
  editing = true;
  setChoosing(true);
  ocean.setEditing(false);
  if ($('preferences').open) $('preferences').close();
  picker.open(value.species, !state.pet.onboardingComplete);
}
$('browse-species').onclick = () => openPicker(draft());
let appearancePreviewVersion = 0;
let appearancePreviewReady = true;
function validateName() {
  const error = petNameError($('name-input').value);
  $('name-error').textContent = error;
  $('name-input').setCustomValidity(error);
  return !error;
}
async function preview(event) {
  validateName();
  const version = ++appearancePreviewVersion;
  appearancePreviewReady = false;
  $('save').disabled = true;
  $('retry-appearance').hidden = true;
  $('appearance-status').textContent = '姿を確認しています…';
  describeSpecies();
  try {
    const loaded = await ocean?.setPet({ ...state.pet, ...draft() });
    if (version !== appearancePreviewVersion || !$('preferences').open) return;
    if (loaded === false)
      throw new Error('姿を読み込めませんでした。再試行するか、別の生きものを選んでください。');
    appearancePreviewReady = true;
    $('appearance-status').textContent = '';
    const sizeChanged = !event || ['species', 'size'].includes(event.target.id);
    if (loaded !== false && sizeChanged && editing && !choosing && $('preferences').open)
      ocean.focusPet();
  } catch (error) {
    if (version !== appearancePreviewVersion || !$('preferences').open) return;
    $('appearance-status').textContent = error.message;
    $('retry-appearance').hidden = false;
  } finally {
    if (version === appearancePreviewVersion && !savingAppearance)
      $('save').disabled = !appearancePreviewReady || !validateName();
  }
}
$('retry-appearance').onclick = () => preview();
let savedAppearance = null;
let savingAppearance = false;
function openEditor(value = state?.pet) {
  if (!state) return;
  appearancePreviewVersion++;
  appearancePreviewReady = true;
  $('appearance-status').textContent = '';
  $('retry-appearance').hidden = true;
  $('save').disabled = false;
  showScreen('pet');
  editing = true;
  fillForm(state.pet);
  savedAppearance = appearanceKey();
  fillForm(value);
  validateName();
  $('save').textContent = state.pet.onboardingComplete ? '保存して閉じる' : 'この子にする';
  $('save-error').textContent = '';
  $('preferences').showModal();
  ocean.setEditing(true, 'preferences');
  ocean.focusPet();
}
$('settings').onclick = () => openEditor();
$('profile').onclick = () => openEditor();
$('pet-form').addEventListener('input', preview);
function requestAppearanceClose() {
  if (savingAppearance) return;
  if (appearanceKey() !== savedAppearance) $('pet-close-dialog').showModal();
  else $('preferences').close();
}
$('close-preferences').onclick = requestAppearanceClose;
$('preferences').addEventListener('cancel', (event) => {
  event.preventDefault();
  requestAppearanceClose();
});
$('pet-close-continue').onclick = () => $('pet-close-dialog').close();
$('pet-close-discard').onclick = () => {
  $('pet-close-dialog').close();
  $('preferences').close();
};
$('pet-close-save').onclick = () => {
  $('pet-close-dialog').close();
  $('pet-form').requestSubmit();
};
$('preferences').addEventListener('close', () => {
  appearancePreviewVersion++;
  if (choosing) return;
  editing = false;
  ocean.setEditing(false);
  if (state) {
    ocean.setPet(state.pet);
    if (!state.pet.onboardingComplete) openPicker(state.pet);
  }
});
$('natural').onclick = () => {
  fillForm({
    ...draft(),
    size: 1,
    color: '#ffffff',
    tint: 0,
    pattern: 'natural',
    patternColor: '#89d5cf',
    patternStrength: 0.4,
  });
  preview();
};
$('pet-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (savingAppearance || !appearancePreviewReady || !validateName()) return;
  savingAppearance = true;
  $('pet-form').inert = true;
  $('pet-form').setAttribute('aria-busy', 'true');
  const saveLabel = $('save').textContent;
  const firstWelcome = !state.pet.onboardingComplete;
  $('save').textContent = '保存しています…';
  $('save').disabled = true;
  $('save-error').textContent = '';
  try {
    const result = await request('pet', 'PATCH', draft());
    editing = false;
    await accept(result);
    $('preferences').close();
    ocean.tell('うちの子の姿を覚えました。');
    if (firstWelcome) firstSteps.start(state.pet);
  } catch (error) {
    $('save-error').textContent = error.message;
  } finally {
    savingAppearance = false;
    if ($('preferences').open) editing = true;
    $('pet-form').inert = false;
    $('pet-form').setAttribute('aria-busy', 'false');
    $('save').textContent = saveLabel;
    $('save').disabled = false;
  }
});
async function showScreen(value) {
  quietUI.wake();
  if (observing) setObservation(false);
  const openingAlbum = value === 'history' && screen !== 'history';
  screen = value;
  if (openingAlbum) memoryUI.opened();
  ocean?.setActive(value === 'pet');
  for (const element of document.querySelectorAll(
    'header,.controls,.sea-note,.nearby-pill,footer,.home-panel,#away-card',
  ))
    element.inert = value !== 'pet';
  document.body.dataset.screen = value;
  if (value === 'pet') ocean?.refreshLayout();
  $('world-panel').hidden = value !== 'world';
  $('history-panel').hidden = value !== 'history';
  for (const id of ['pet', 'world', 'history']) {
    if (id === value) $('nav-' + id).setAttribute('aria-current', 'page');
    else $('nav-' + id).removeAttribute('aria-current');
  }
  if (value === 'world') {
    $('world-error').textContent = '海の地図を準備しています…';
    try {
      if (!globePromise)
        globePromise = createGlobe($('globe'), (selection) => {
          selectedPoint = selection;
          $('selected-point').hidden = false;
          $('selected-point').textContent = '選んだ場所：' + selection.label;
          $('travel-error').textContent = '';
          const selectedSea = selection.place
            ? SEA_PLACES.find((place) => place.id === selection.place)
            : seaDescription(selection.point);
          seaChooser.select(selectedSea);
          updateDepartureButton();
          if (selection.place) selectedSeaId = selection.place;
          $('sea-preview').textContent =
            selection.label + 'を選択中。お出かけ先か水槽の場所にできます。';
        });
      globe = await globePromise;
      $('world-error').textContent = '';
      globe.update(state.pet, state.serverTime + Date.now() - state.receivedAt, state.neighbors);
      globe.show(screen === 'world');
      globe.focus();
    } catch (error) {
      $('world-error').textContent = error.message;
      globePromise = null;
    }
  } else globe?.show(false);
}
for (const id of ['pet', 'world', 'history'])
  $('nav-' + id).onclick = () => {
    if (state) showScreen(id);
  };
function updateDepartureButton() {
  if (!state) return;
  const point =
    selectedPoint?.point ||
    SEA_PLACES.find((place) => place.id === (selectedPoint?.place || selectedSeaId))?.point;
  const buttonState = departureState(state.pet, point, departing);
  $('depart').disabled = buttonState.disabled;
  $('depart').textContent = buttonState.label;
  $('depart').setAttribute('aria-busy', String(departing));
}
$('depart').onclick = async () => {
  departing = true;
  updateDepartureButton();
  $('travel-error').textContent = '';
  try {
    const choice = selectedPoint || { place: selectedSeaId };
    await accept(await request('destination', 'POST', { revision: state.pet.revision, ...choice }));
    $('travel-error').textContent = '新しい旅がはじまりました。';
  } catch (error) {
    $('travel-error').textContent = error.message;
  } finally {
    departing = false;
    updateDepartureButton();
  }
};
$('place-home').onclick = async () => {
  $('place-home').disabled = true;
  $('travel-error').textContent = '';
  try {
    await accept(
      await request('home', 'PATCH', {
        revision: state.pet.revision,
        ...(selectedPoint || { place: selectedSeaId }),
      }),
    );
    $('travel-error').textContent =
      '水槽の場所を変更しました。うちの子が新しいホームへ向かいます。';
  } catch (error) {
    $('travel-error').textContent = error.message;
  } finally {
    $('place-home').disabled = false;
  }
};
$('show-currents').onchange = () => globe?.setCurrents($('show-currents').checked);
$('globe-focus').onclick = () => globe?.focus();
$('globe-zoom-in').onclick = () => globe?.zoom(0.85);
$('globe-zoom-out').onclick = () => globe?.zoom(1.18);
let capturedPhoto = null;
let capturedPhotoStamp = '';
function updatePhotoCaption() {
  if (!capturedPhoto) return;
  const withCaption = $('photo-caption').checked;
  const url = withCaption ? capturedPhoto.captionUrl : capturedPhoto.plainUrl;
  $('photo-preview').src = url;
  $('download-photo').href = url;
  $('download-photo').download =
    `うみのこ-${capturedPhotoStamp}-${withCaption ? '名前入り' : '名前なし'}.png`;
}
function capturePhoto() {
  if (!state || !ocean || (state.pet.phase !== 'home' && !ocean.isTraveling())) return;
  capturedPhoto = ocean.photo($('sea-title').textContent);
  capturedPhotoStamp = new Date().toISOString().replace(/[:.]/g, '-');
  updatePhotoCaption();
  $('photo-dialog').showModal();
}
$('photo-caption').onchange = updatePhotoCaption;
$('retake-photo').onclick = () => $('photo-dialog').close();
$('photo-dialog').addEventListener('close', () => {
  capturedPhoto = null;
  capturedPhotoStamp = '';
  $('photo-preview').removeAttribute('src');
  $('download-photo').removeAttribute('href');
});
$('photo').onclick = capturePhoto;
$('observation-photo').onclick = capturePhoto;
function setObservation(value) {
  if (value && (!state || !ocean || screen !== 'pet' || choosing)) return;
  observing = value;
  document.body.classList.toggle('observing', value);
  ocean?.refreshLayout();
  $('observation-controls').hidden = !value;
  $(value ? 'stop-observing' : 'observe').focus();
}
$('observe').onclick = () => setObservation(true);
$('stop-observing').onclick = () => setObservation(false);
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && observing && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    setObservation(false);
  }
});
$('close-photo').onclick = () => $('photo-dialog').close();
$('nearby').onclick = () => $('neighbors-dialog').showModal();
$('close-neighbors').onclick = () => $('neighbors-dialog').close();
const refreshState = createStateRefresher({
  canRefresh: () =>
    !!state &&
    !editing &&
    !savingAppearance &&
    !careUI.isBusy() &&
    !memoryUI.isBusy() &&
    !choosing &&
    !$('tank-dialog').open &&
    !$('recovery-dialog').open &&
    !document.hidden,
  getState: () => state,
  read: () => request('me'),
  accept,
  onError: (error) => {
    $('connection-status').textContent = error.message;
  },
});
setInterval(refreshState, POLL_MS);
document.addEventListener('visibilitychange', refreshState);
for (const id of ['tank-dialog', 'preferences']) $(id).addEventListener('close', refreshState);
for (const id of ['tank-dialog', 'preferences'])
  $(id).addEventListener('close', () => syncOcean(true));
setInterval(updateJourney, 1000);
createRecoveryUI({
  request,
  getState: () => state,
  onIssued: (pet, previousRevision) => {
    if (state?.pet.id === pet.id && state.pet.revision === previousRevision)
      state.pet = { ...state.pet, revision: pet.revision, recoveryIssuedAt: pet.recoveryIssuedAt };
  },
});
$('recovery-dialog').addEventListener('close', refreshState);
connect();
