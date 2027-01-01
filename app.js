'use strict';

const CAPABILITIES = [
  'getRunningContext', 'getUserContext', 'getMeetingParticipants',
  'onParticipantChange', 'onMyUserContextChange', 'onRunningContextChange',
  'addParticipantPins', 'removeParticipantPins',
  'addParticipantSpotlight', 'removeParticipantSpotlights', 'getParticipantSpotlights',
];

const demo = new URLSearchParams(location.search).has('demo');
const sdk = demo ? fakeSdk() : window.zoomSdk;

const $ = (id) => document.getElementById(id);
const state = {
  people: [],
  me: null,
  mode: 'led',          // 'led' = pin on 2nd screen, 'here' = pin on 1st, 'all' = spotlight
  live: null,           // participantUUID currently shown by this app
  editing: false,
  ready: false,
  busy: false,
  hidden: new Set(load('hidden', [])),
};

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not essential */ }
}

function say(text, isError = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', isError);
}

const explain = (err) => (err && (err.message || err.code)) || String(err);

/* ---------- Zoom actions ---------- */

async function clearShown(mode) {
  if (mode === 'all') {
    await sdk.removeParticipantSpotlights({ participantUUIDs: [] });
    return;
  }
  const secondaryDisplay = mode === 'led';
  try {
    await sdk.removeParticipantPins({ participantUUIDs: [], secondaryDisplay });
  } catch (err) {
    if (!state.live) throw err;
    await sdk.removeParticipantPins({ participantUUIDs: [state.live], secondaryDisplay });
  }
}

async function spotlight(uuid) {
  const before = (await sdk.getParticipantSpotlights()).participantUUIDs || [];
  // Add the new one first, then drop the old ones, so the screen never falls back in between.
  if (!before.includes(uuid)) await sdk.addParticipantSpotlight({ participantUUID: uuid });
  const old = before.filter((id) => id !== uuid);
  if (old.length) await sdk.removeParticipantSpotlights({ participantUUIDs: old });
}

async function pin(uuid, secondaryDisplay) {
  const add = () => sdk.addParticipantPins({ participantUUIDs: [uuid], secondaryDisplay });
  // The 2nd screen holds only one pin, so remove the old one before adding.
  if (state.live && state.live !== uuid) {
    await sdk.removeParticipantPins({ participantUUIDs: [state.live], secondaryDisplay })
      .catch(() => {});
  }
  try {
    await add();
  } catch {
    // Something pinned by hand may be in the way: clear everything and try once more.
    await sdk.removeParticipantPins({ participantUUIDs: [], secondaryDisplay });
    await add();
  }
}

async function run(task) {
  if (!state.ready || state.busy) return;
  state.busy = true;
  document.body.classList.add('busy');
  try {
    await task();
  } catch (err) {
    say(`Zoom refused: ${explain(err)}`, true);
  } finally {
    state.busy = false;
    document.body.classList.remove('busy');
    render();
  }
}

const show = (person) => run(async () => {
  if (state.mode === 'all') await spotlight(person.participantUUID);
  else await pin(person.participantUUID, state.mode === 'led');
  state.live = person.participantUUID;
  say(`Showing ${person.screenName}`);
});

const showGallery = () => run(async () => {
  await clearShown(state.mode);
  state.live = null;
  say('Back to normal view');
});

/* ---------- Screen ---------- */

const visiblePeople = () => state.people.filter((p) => !state.hidden.has(p.screenName));

function render() {
  const list = $('list');
  list.replaceChildren();
  const people = state.editing ? state.people : visiblePeople();

  people.forEach((person, i) => {
    const li = document.createElement('li');
    const name = person.screenName + (person.participantUUID === state.me ? ' (this computer)' : '');

    if (state.editing) {
      const label = document.createElement('label');
      label.className = 'pick';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !state.hidden.has(person.screenName);
      box.addEventListener('change', () => {
        if (box.checked) state.hidden.delete(person.screenName);
        else state.hidden.add(person.screenName);
        save('hidden', [...state.hidden]);
      });
      label.append(box, document.createTextNode(name));
      li.append(label);
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'branch';
      const live = person.participantUUID === state.live;
      button.setAttribute('aria-pressed', String(live));
      const key = document.createElement('kbd');
      key.textContent = i < 9 ? String(i + 1) : '';
      const text = document.createElement('span');
      text.textContent = name;
      button.append(key, text);
      if (live) {
        const badge = document.createElement('strong');
        badge.textContent = 'LIVE';
        button.append(badge);
      }
      button.addEventListener('click', () => show(person));
      li.append(button);
    }
    list.append(li);
  });

  $('gallery').disabled = !state.ready;
  $('edit').disabled = !state.ready;
  $('edit').textContent = state.editing ? 'Done' : 'Choose which names show';
}

async function refresh() {
  if (!state.ready) return;
  try {
    const { participants } = await sdk.getMeetingParticipants();
    state.people = [...participants].sort((a, b) => a.screenName.localeCompare(b.screenName));
    if (state.live && !participants.some((p) => p.participantUUID === state.live)) {
      state.live = null;
      say('The live branch left the meeting', true);
    }
    render();
  } catch (err) {
    say(`Could not read the list: ${explain(err)}`, true);
  }
}

/* ---------- Start up ---------- */

// Subscribe once, even before we are host, so that being made co-host reconnects by itself.
let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  sdk.onMyUserContextChange(() => connect());
  sdk.onRunningContextChange(() => connect());
  sdk.onParticipantChange(() => refresh());
}

async function connect() {
  state.ready = false;
  if (!sdk) return say('Zoom did not load. Open this app from inside Zoom.', true);
  try {
    await sdk.config({ version: '0.16', capabilities: CAPABILITIES });
    listen();
    const { context } = await sdk.getRunningContext();
    if (context !== 'inMeeting' && context !== 'inWebinar') {
      return say('Start or join a meeting, then open this app.', true);
    }
    const user = await sdk.getUserContext();
    if (user.role !== 'host' && user.role !== 'coHost') {
      return say('Make this account host or co-host to switch videos.', true);
    }
    state.me = user.participantUUID;
    state.ready = true;
    say('Ready. Tap a branch.');
    await refresh();
  } catch (err) {
    say(`Could not connect: ${explain(err)}`, true);
  } finally {
    render();
  }
}

$('refresh').addEventListener('click', () => (state.ready ? refresh() : connect()));
$('gallery').addEventListener('click', showGallery);
$('edit').addEventListener('click', () => { state.editing = !state.editing; render(); });

$('modes').addEventListener('change', (event) => {
  const next = event.target.value;
  const previous = state.mode;
  if (state.busy || !state.ready) { state.mode = next; return; }
  run(async () => {
    // Undo whatever the old mode was showing before switching.
    if (state.live) await clearShown(previous);
    state.live = null;
    state.mode = next;
    say(next === 'all' ? 'Everyone mode: branches will see your choice too.' : 'Ready. Tap a branch.');
  }).then(() => {
    document.querySelector(`input[value="${state.mode}"]`).checked = true;
  });
});

document.addEventListener('keydown', (event) => {
  if (state.editing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '0') return showGallery();
  const person = visiblePeople()[Number(event.key) - 1];
  if (person) show(person);
});

connect();

/* ---------- Demo mode: open index.html?demo in a normal browser ---------- */

function fakeSdk() {
  const people = ['Media Desk', 'Branch A', 'Branch B', 'Branch C', 'Branch D']
    .map((screenName, i) => ({ screenName, participantUUID: `demo-${i}`, role: 'attendee' }));
  let spot = [];
  const log = [];
  window.demoLog = log;
  const record = (name) => async (args) => { log.push([name, args]); return {}; };
  return {
    config: async () => ({}),
    getRunningContext: async () => ({ context: 'inMeeting' }),
    getUserContext: async () => ({ role: 'host', participantUUID: 'demo-0' }),
    getMeetingParticipants: async () => ({ participants: people }),
    getParticipantSpotlights: async () => ({ participantUUIDs: [...spot] }),
    addParticipantSpotlight: async (a) => { spot.push(a.participantUUID); return record('addSpot')(a); },
    removeParticipantSpotlights: async (a) => {
      spot = a.participantUUIDs.length ? spot.filter((id) => !a.participantUUIDs.includes(id)) : [];
      return record('removeSpot')(a);
    },
    addParticipantPins: record('addPin'),
    removeParticipantPins: record('removePin'),
    onParticipantChange: (handler) => { window.demoLeave = (i) => { people.splice(i, 1); handler(); }; },
    onMyUserContextChange: () => {},
    onRunningContextChange: () => {},
  };
}
