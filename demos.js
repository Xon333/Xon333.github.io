// Interactive previews for the project terminal. All data is sample data.
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, motion.matches ? 0 : ms));
const SVG = 'http://www.w3.org/2000/svg';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svg(tag, attributes = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function press(buttons, active) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
}

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// Deterministic noise so the sample charts look identical on every load.
function noise(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export function stepFocus(event, buttons, activate = true) {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  const index = buttons.indexOf(event.target);
  if (index === -1) return false;
  event.preventDefault();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const next = buttons[(index + step + buttons.length) % buttons.length];
  next.focus({ preventScroll: true });
  if (activate) next.click();
  return true;
}

/* ---------------------------------------------------------------- t3oxide */

const THREADS = {
  release: {
    suggestion: 'Add the install steps to the release notes',
    log: [
      { who: 'you', text: 'Check the release candidate and prepare the handoff.' },
      { who: 'agent', title: 'Release candidate ready', text: 'Drafts survived a restart. The install notes need review.', checks: [['done', 'Release build'], ['done', 'Workspace smoke test']] },
    ],
    reply: { who: 'agent', title: 'Release notes updated', text: 'Added an Install section:', code: ['cargo build --locked --release', './target/release/t3oxide envs', './target/release/t3oxide rex --env desk'] },
  },
  design: {
    suggestion: 'Ship it',
    log: [
      { who: 'you', text: 'Keep the selection when Browse refreshes.' },
      { who: 'agent', title: 'Ready for review', text: '1 file changed · 14 tests passed', diff: [['path', 'src/ui/browse.rs'], ['hunk', '@@ fn refresh(&mut self)'], ['del', '-    self.selected = None;'], ['add', '+    self.selected = self.keep_selection();'], ['ctx', '     self.rows = rows;']] },
    ],
    reply: { who: 'agent', title: 'Merged', text: 'Squashed into main · CI green · Browse keeps its row.' },
  },
  docs: {
    suggestion: 'Summarise what changed',
    log: [
      { who: 'you', text: 'Check the shortcut guide against the current build.' },
      { who: 'agent', title: 'Working', checks: [['done', 'Read shortcut guide'], ['done', 'Check command names'], ['run', 'Verify links']] },
    ],
    reply: { who: 'agent', text: 'F3 Browse, F4 Details and F5 Activity now match the guide.' },
  },
  packaging: {
    suggestion: 'Show me the log',
    log: [
      { who: 'agent', title: 'Packaging check failed', error: ['$ cargo deb', 'error: missing `license` in', '       [package.metadata.deb]'], question: { text: 'Add the license field and rerun?', options: ['Fix and rerun', 'Leave it'] } },
    ],
    answers: {
      'Fix and rerun': { who: 'agent', title: 'Package built', checks: [['done', 'Add license = "MIT"'], ['done', 'cargo deb'], ['done', 't3oxide_0.9.0_amd64.deb']] },
      'Leave it': { who: 'agent', text: 'Left as is. The check stays red until the field is added.' },
    },
    reply: { who: 'agent', text: 'The manifest has no license field for the .deb target.' },
  },
  notes: {
    suggestion: 'Mention the keyboard fixes',
    log: [
      { who: 'agent', title: 'Release notes drafted', bullets: ['Browse keeps requests easy to spot.', 'Rex Native follows the terminal palette.', 'Drafts return when you reopen a thread.'], question: { text: 'Publish these notes with the release?', options: ['Publish', 'Hold'] } },
    ],
    answers: {
      Publish: { who: 'agent', title: 'Published', text: 'Notes attached to v0.9.0. Hubs were told.' },
      Hold: { who: 'agent', text: 'Holding. The draft stays here for later.' },
    },
    reply: { who: 'agent', text: 'Added under Fixes: arrow keys no longer drop the selection.' },
  },
  build: {
    suggestion: 'Run it again',
    log: [
      { who: 'you', text: 'Verify the build on the release profile.' },
      { who: 'agent', title: 'Build verified', meter: [['cargo test', 1, '142 passed'], ['clippy', 1, '0 warnings'], ['smoke', 1, '3 / 3'], ['bench', 0.82, '−4% startup']] },
    ],
    reply: { who: 'agent', title: 'Verified again', text: 'Same result · 142 passed · 0 warnings.' },
  },
};

function renderMessage(message) {
  const box = el('div', `msg msg-${message.who}`);
  box.append(el('b', '', message.who === 'you' ? 'You' : 'Agent'));
  if (message.title) box.append(el('p', 'msg-title', message.title));
  if (message.text) box.append(el('p', '', message.text));
  if (message.bullets) {
    const list = el('ul', 'msg-bullets');
    for (const item of message.bullets) list.append(el('li', '', item));
    box.append(list);
  }
  if (message.code) {
    const code = el('div', 'msg-code');
    for (const line of message.code) code.append(el('code', '', line));
    box.append(code);
  }
  if (message.diff) {
    const diff = el('div', 'msg-diff');
    for (const [kind, line] of message.diff) diff.append(el('code', `diff-${kind}`, line));
    box.append(diff);
  }
  if (message.checks) {
    const list = el('ul', 'msg-checks');
    for (const [state, item] of message.checks) {
      const row = el('li', '', item);
      row.dataset.state = state;
      list.append(row);
    }
    box.append(list);
  }
  if (message.error) {
    const error = el('div', 'msg-error');
    for (const line of message.error) error.append(el('code', '', line));
    box.append(error);
  }
  if (message.meter) {
    const meter = el('dl', 'msg-meter');
    for (const [name, fill, value] of message.meter) {
      const row = el('div');
      const bar = el('span', 'meter-bar');
      bar.style.setProperty('--fill', fill);
      row.append(el('dt', '', name), bar, el('dd', '', value));
      meter.append(row);
    }
    box.append(meter);
  }
  if (message.question) {
    const question = el('div', 'msg-question');
    question.append(el('p', '', message.question.text));
    if (message.answered) {
      question.append(el('p', 'msg-answered', `› ${message.answered}`));
    } else {
      const options = el('div', 'msg-options');
      message.question.options.forEach((option, index) => {
        const button = el('button', '', option);
        button.type = 'button';
        button.dataset.answer = option;
        button.prepend(el('kbd', '', String(index + 1)));
        options.append(button);
      });
      question.append(options);
    }
    box.append(question);
  }
  return box;
}

function mountT3oxide(root) {
  const log = root.querySelector('#tui-log');
  const title = root.querySelector('#tui-title');
  const form = root.querySelector('#tui-composer');
  const input = root.querySelector('#tui-input');
  const run = root.querySelector('#tui-run');
  const needs = root.querySelector('#tui-needs');
  const buttons = Array.from(root.querySelectorAll('.thread'));
  const threads = structuredClone(THREADS);
  for (const button of buttons) threads[button.dataset.thread].title = button.textContent;

  let current = 'release';
  let working = 0;
  let spinner = 0;
  let started = false;

  const picker = root.querySelector('.thread-picker');
  const selectThread = picker.querySelector('select');
  const stateLabel = root.querySelector('#tui-state');
  for (const button of buttons) selectThread.add(new Option(button.textContent, button.dataset.thread));
  picker.hidden = false;
  selectThread.addEventListener('change', () => select(buttons[selectThread.selectedIndex]));

  const paneButtons = Array.from(root.querySelectorAll('.tui-panes button'));
  const activity = root.querySelector('#tui-activity');
  function showActivity() {
    const thread = threads[current];
    const pending = thread.log.filter((message) => message.question && !message.answered);
    const rows = [
      ['Thread', thread.title], ['State', stateLabel.textContent],
      ['Messages', thread.log.length], ['Needs a reply', pending.length],
    ];
    activity.replaceChildren(...rows.map(([name, value]) => {
      const row = el('div');
      row.append(el('dt', '', name), el('dd', '', value));
      return row;
    }));
  }

  for (const button of paneButtons) button.addEventListener('click', () => {
    press(paneButtons, button);
    activity.hidden = button.getAttribute('aria-controls') !== activity.id;
    log.hidden = !activity.hidden;
    root.querySelector('#tui-pane-label').textContent = button.textContent.toLowerCase();
    if (!activity.hidden) showActivity();
  });

  function render() {
    const thread = threads[current];
    // Fold old turns so the browser can scroll the whole document naturally.
    const previous = thread.log.slice(0, -2);
    log.replaceChildren();
    if (previous.length) {
      const history = el('details', 'tui-history');
      history.append(el('summary', '', `${previous.length} earlier message${previous.length === 1 ? '' : 's'}`));
      history.append(...previous.map(renderMessage));
      log.append(history);
    }
    log.append(...thread.log.slice(-2).map(renderMessage));
    title.textContent = thread.title;
    stateLabel.textContent = buttons.find((button) => button.dataset.thread === current).dataset.state;
    selectThread.value = current;
    if (!activity.hidden) showActivity();
    input.value = thread.draft ?? '';
    input.placeholder = thread.suggestion;
  }

  function setState(id, state) {
    buttons.find((button) => button.dataset.thread === id).dataset.state = state;
    const count = buttons.filter((button) => ['failed', 'waiting'].includes(button.dataset.state)).length;
    needs.textContent = `(${count})`;
    if (current === id) {
      stateLabel.textContent = state;
      if (!activity.hidden) showActivity();
    }
  }

  function setWorking(delta) {
    working += delta;
    if (working > 0 && !spinner) {
      const frames = '▁▂▃▄▅▆▇█▇▆▅▄▃▂';
      let index = 0;
      spinner = setInterval(() => {
        index = (index + 1) % frames.length;
        run.textContent = `${frames[index]} Working`;
      }, 70);
      run.textContent = `${frames[0]} Working`;
    } else if (working === 0) {
      clearInterval(spinner);
      spinner = 0;
      run.textContent = '';
    }
  }

  async function post(id, message, delay = 650) {
    setWorking(1);
    await wait(delay);
    setWorking(-1);
    threads[id].log.push(message);
    if (id !== current) {
      buttons.find((button) => button.dataset.thread === id).dataset.unread = '';
      return;
    }
    render();
  }

  function say(text) {
    const message = { who: 'you', text };
    threads[current].log.push(message);
    render();
  }

  async function finishDocs() {
    await wait(2600);
    const message = threads.docs.log[1];
    message.checks[2][0] = 'done';
    message.title = 'Docs pass complete';
    if (current === 'docs') render();
    setState('docs', 'done');
    await post('docs', { who: 'agent', text: 'All 3 checks passed. 2 links updated.' }, 300);
  }

  function select(button) {
    if (button.dataset.thread === current) return;
    press(buttons, button);
    current = button.dataset.thread;
    delete button.dataset.unread;
    render();
  }

  root.querySelector('.tui-browse').addEventListener('click', (event) => {
    const button = event.target.closest('.thread');
    if (button) select(button);
  });
  root.querySelector('.tui-browse').addEventListener('keydown', (event) => stepFocus(event, buttons));

  input.addEventListener('input', () => {
    threads[current].draft = input.value;
    buttons.find((button) => button.dataset.thread === current).toggleAttribute('data-draft', input.value.trim() !== '');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    paneButtons[0].click();
    const thread = threads[current];
    const text = input.value.trim() || thread.suggestion;
    input.value = '';
    thread.draft = '';
    buttons.find((button) => button.dataset.thread === current).removeAttribute('data-draft');
    say(text);
    post(current, thread.reply ?? { who: 'agent', text: 'Noted.' });
    thread.reply = { who: 'agent', text: `Noted. I'll fold that into ${thread.title}.` };
  });

  function answer(option) {
    const id = current;
    const message = threads[id].log.find((entry) => entry.question && !entry.answered);
    if (!message) return;
    message.answered = option;
    say(option);
    setState(id, 'done');
    post(id, threads[id].answers[option], 900);
  }

  log.addEventListener('click', (event) => {
    const button = event.target.closest('[data-answer]');
    if (button) answer(button.dataset.answer);
  });

  root.addEventListener('keydown', (event) => {
    if (event.target === input || !/^[1-9]$/.test(event.key)) return;
    const option = log.querySelectorAll('[data-answer]')[Number(event.key) - 1];
    if (option) answer(option.dataset.answer);
  });

  render();
  return {
    show() {
      if (started) return;
      started = true;
      finishDocs();
    },
  };
}

/* ---------------------------------------------------------------- ytfast */

const TRACKS = [
  { title: 'Glass Current', artist: 'Sample Artist', collection: 'After Hours', length: 222, hue: 330 },
  { title: 'Night Ferry', artist: 'Sample Artist', collection: 'After Hours', length: 198, hue: 152 },
  { title: 'Lowlight', artist: 'Demo Ensemble', collection: 'Liked songs', length: 251, hue: 205 },
  { title: 'Paper Satellites', artist: 'Demo Ensemble', collection: 'Liked songs', length: 184, hue: 28 },
  { title: 'Long Rides', artist: 'Field Tapes', collection: 'Long Rides', length: 263, hue: 96 },
];

const LIBRARY = {
  search: { query: 'glass', rows: [[0, 'Glass Current', 'Sample Artist']] },
  playlists: { rows: [[4, 'Long Rides', '61 songs'], [0, 'After Hours', '24 songs'], [2, 'Focus', '38 songs']] },
  liked: { rows: [[2, 'Lowlight', '4:11'], [3, 'Paper Satellites', '3:04'], [1, 'Night Ferry', '3:18']] },
  albums: { rows: [[0, 'After Hours', 'Sample Artist'], [4, 'Field Tapes', 'Field Tapes']] },
};

function mountYtfast(root) {
  const titleNode = root.querySelector('#yt-title');
  const artistNode = root.querySelector('#yt-artist');
  const time = root.querySelector('#yt-time');
  const duration = root.querySelector('#yt-duration');
  const seek = root.querySelector('#yt-seek');
  const play = root.querySelector('#yt-play');
  const shuffle = root.querySelector('#yt-shuffle');
  const list = root.querySelector('#yt-list');
  const launchers = Array.from(root.querySelectorAll('[data-launch]'));
  let index = 0;
  let position = 78;
  let playing = true;
  let timer = 0;
  let visible = false;
  let last = 0;

  function paint() {
    const track = TRACKS[index];
    titleNode.textContent = track.title;
    artistNode.textContent = `${track.artist} · ${track.collection}`;
    seek.max = track.length;
    seek.value = position;
    seek.style.setProperty('--progress', `${(position / track.length) * 100}%`);
    time.textContent = clock(position);
    duration.textContent = clock(track.length);
    root.style.setProperty('--art-hue', track.hue);
    root.toggleAttribute('data-playing', playing);
    play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }

  function load(next, autoplay = true) {
    index = (next + TRACKS.length) % TRACKS.length;
    position = 0;
    playing = autoplay;
    paint();
    sync();
  }

  function step(direction) {
    if (shuffle.getAttribute('aria-pressed') === 'true' && direction > 0) {
      load(index + 1 + Math.floor(Math.random() * (TRACKS.length - 1)));
    } else {
      load(index + direction);
    }
  }

  function tick(now) {
    position += (now - last) / 1000;
    last = now;
    if (position >= TRACKS[index].length) step(1);
    else paint();
  }

  function sync() {
    const run = visible && playing && document.visibilityState === 'visible';
    if (run && !timer) {
      last = performance.now();
      timer = setInterval(() => tick(performance.now()), 250);
    } else if (!run && timer) {
      clearInterval(timer);
      timer = 0;
    }
  }

  function toggle() {
    playing = !playing;
    paint();
    sync();
  }

  function collapse() {
    for (const launcher of launchers) launcher.setAttribute('aria-expanded', 'false');
    list.hidden = true;
  }

  function expand(launcher) {
    const open = launcher.getAttribute('aria-expanded') === 'true';
    collapse();
    if (open) return;
    launcher.setAttribute('aria-expanded', 'true');
    const { query, rows } = LIBRARY[launcher.dataset.launch];
    const items = [];
    if (query) {
      const row = el('li', 'yt-query');
      row.append(el('kbd', '', '⌘F'), el('span', '', query), el('span', 'yt-caret'));
      items.push(row);
    }
    for (const [track, name, detail] of rows) {
      const row = el('li');
      const button = el('button');
      button.type = 'button';
      button.dataset.track = track;
      button.append(el('span', '', name), el('span', 'yt-row-detail', detail));
      row.append(button);
      items.push(row);
    }
    list.replaceChildren(...items);
    list.hidden = false;
  }

  play.addEventListener('click', toggle);
  root.querySelector('#yt-prev').addEventListener('click', () => (position > 3 ? (position = 0, paint()) : step(-1)));
  root.querySelector('#yt-next').addEventListener('click', () => step(1));
  shuffle.addEventListener('click', () => {
    const on = shuffle.getAttribute('aria-pressed') !== 'true';
    shuffle.setAttribute('aria-pressed', String(on));
    shuffle.textContent = on ? 'Shuffle On' : 'Shuffle Off';
  });
  seek.addEventListener('input', () => {
    position = Number(seek.value);
    paint();
  });
  for (const launcher of launchers) launcher.addEventListener('click', () => expand(launcher));
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-track]');
    if (button) load(Number(button.dataset.track));
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !list.hidden) {
      collapse();
    } else if (event.key === ' ' && event.target !== seek && !event.target.matches('button')) {
      event.preventDefault();
      toggle();
    }
  });
  document.addEventListener('visibilitychange', sync);

  paint();
  return {
    show() {
      visible = true;
      sync();
    },
    hide() {
      visible = false;
      sync();
    },
  };
}

/* ---------------------------------------------------------------- NodeVelo */

function rideSamples() {
  const random = noise(7);
  const samples = [];
  const segments = [
    [40, (t) => 135 + t * 55, null],
    [32, () => 252, 'I1'], [16, () => 150, null],
    [32, () => 246, 'I2'], [16, () => 150, null],
    [32, (t) => (t < 0.5 ? 248 : 248 - (t - 0.5) * 80), 'I3'],
    [24, (t) => 160 - t * 40, null],
  ];
  for (const [count, power, lap] of segments) {
    for (let i = 0; i < count; i++) {
      const jitter = (random() - 0.5) * (lap ? 18 : 26);
      samples.push({ watts: Math.round(power(i / count) + jitter), lap });
    }
  }
  return samples;
}

function mountNodeVelo(root) {
  const chart = root.querySelector('#nv-chart');
  const readout = root.querySelector('#nv-readout');
  const samples = rideSamples();
  const width = 400;
  const height = 120;
  const max = 340;
  const x = (i) => (i / (samples.length - 1)) * width;
  const y = (watts) => height - (watts / max) * height;

  const graph = svg('svg', { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const defs = svg('defs');
  const fill = svg('linearGradient', { id: 'nv-fill', x1: 0, y1: 0, x2: 0, y2: 1 });
  fill.append(svg('stop', { offset: 0, 'stop-color': 'currentColor', 'stop-opacity': 0.32 }), svg('stop', { offset: 1, 'stop-color': 'currentColor', 'stop-opacity': 0 }));
  defs.append(fill);
  graph.append(defs);

  let start = 0;
  samples.forEach((sample, i) => {
    const next = samples[i + 1];
    if (sample.lap && (!next || next.lap !== sample.lap)) {
      const band = svg('rect', { class: `nv-target${sample.lap === 'I3' ? ' nv-target-low' : ''}`, x: x(start), y: y(260), width: x(i) - x(start), height: y(240) - y(260) });
      const label = svg('text', { class: 'nv-lap', x: x(start) + 3, y: y(268) });
      label.textContent = sample.lap;
      graph.append(band, label);
    }
    if (sample.lap && samples[i - 1]?.lap !== sample.lap) start = i;
  });

  const ftp = svg('line', { class: 'nv-ftp', x1: 0, x2: width, y1: y(265), y2: y(265) });
  const points = samples.map((sample, i) => `${x(i).toFixed(1)},${y(sample.watts).toFixed(1)}`);
  const area = svg('path', { class: 'nv-area', d: `M0,${height} L${points.join(' L')} L${width},${height}Z` });
  const line = svg('polyline', { class: 'nv-line', points: points.join(' ') });
  const cursor = svg('line', { class: 'nv-cursor', y1: 0, y2: height, x1: -10, x2: -10 });
  const dot = svg('circle', { class: 'nv-dot', r: 2.6, cx: -10, cy: -10 });
  graph.append(ftp, area, line, cursor, dot);
  chart.prepend(graph);

  const resting = 'FTP 265 W · hover the trace';
  readout.textContent = resting;
  chart.addEventListener('pointermove', (event) => {
    const box = chart.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1);
    const i = Math.round(ratio * (samples.length - 1));
    const sample = samples[i];
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    dot.setAttribute('cx', x(i));
    dot.setAttribute('cy', y(sample.watts));
    readout.textContent = `${clock(i * 15)} · ${sample.watts} W${sample.lap ? ` · ${sample.lap}` : ''}`;
  });
  chart.addEventListener('pointerleave', () => {
    cursor.setAttribute('x1', -10);
    cursor.setAttribute('x2', -10);
    dot.setAttribute('cy', -10);
    readout.textContent = resting;
  });

  // Weekly load against the planned envelope.
  const week = root.querySelector('#nv-week');
  const days = [['M', 62], ['T', 0], ['W', 88], ['T', 45], ['F', 0], ['S', 74], ['S', null, 110]];
  const load = svg('svg', { viewBox: '0 0 280 96', 'aria-hidden': 'true' });
  const envelope = svg('path', { class: 'nv-envelope', d: 'M0,52 C60,44 120,40 280,30 L280,62 C120,70 60,74 0,80Z' });
  load.append(envelope);
  days.forEach(([label, value, planned], i) => {
    const cx = 20 + i * 40;
    const amount = value ?? planned;
    const bar = svg('rect', { class: value === null ? 'nv-planned' : 'nv-done', x: cx - 9, y: 84 - amount * 0.62, width: 18, height: Math.max(amount * 0.62, 1.5), rx: 1.5 });
    const text = svg('text', { class: 'nv-day', x: cx, y: 95 });
    text.textContent = label;
    load.append(bar, text);
  });
  week.append(load);

  const publish = root.querySelector('#nv-publish');
  publish.addEventListener('click', async () => {
    if (publish.dataset.state) return;
    publish.dataset.state = 'busy';
    publish.textContent = 'Publishing…';
    await wait(800);
    publish.dataset.state = 'done';
    publish.textContent = '✓ On the calendar · sample';
  });

  return {};
}

/* ---------------------------------------------------------------- Human Atlas */

const PARTS = {
  humerus: ['Humerus', 'Humerus · skeletal system', 'Its distal end meets radius and ulna at the elbow.'],
  radius: ['Radius', 'Radius · skeletal system', 'Rolls around the ulna to turn the palm.'],
  ulna: ['Ulna', 'Ulna · skeletal system', 'The olecranon forms the point of the elbow.'],
  biceps: ['Biceps brachii', 'Musculus biceps brachii · muscular', 'Flexes the elbow and turns the palm up.'],
  brachialis: ['Brachialis', 'Musculus brachialis · muscular', 'Main elbow flexor, deep to the biceps.'],
  triceps: ['Triceps brachii', 'Musculus triceps brachii · muscular', 'Straightens the elbow.'],
};

function mountAtlas(root) {
  const figure = root.querySelector('#atlas-figure');
  const flip = figure.querySelector('.atlas-flip');
  const label = figure.querySelector('#atlas-label');
  const leader = figure.querySelector('#atlas-leader');
  const tag = figure.querySelector('#atlas-tag');
  const listButtons = Array.from(root.querySelectorAll('[data-part]:not(path)'));
  const shapes = Array.from(figure.querySelectorAll('path[data-part]'));
  const toggles = Object.fromEntries(Array.from(root.querySelectorAll('[data-toggle]'), (button) => [button.dataset.toggle, button]));
  let selected = 'humerus';

  const on = (name) => toggles[name].getAttribute('aria-pressed') === 'true';

  function paint() {
    const [name, latin, note] = PARTS[selected];
    root.querySelector('#atlas-name').textContent = name;
    root.querySelector('#atlas-latin').textContent = latin;
    root.querySelector('#atlas-note').textContent = note;
    press(listButtons, listButtons.find((button) => button.dataset.part === selected));

    const left = on('side');
    flip.setAttribute('transform', left ? 'translate(220 0) scale(-1 1)' : '');
    toggles.side.textContent = left ? 'Left' : 'Right';
    figure.setAttribute('aria-label', `Schematic ${left ? 'left' : 'right'} elbow with bones and muscles`);
    figure.querySelector('.layer-bone').classList.toggle('is-off', !on('bone'));
    figure.querySelector('.layer-muscle').classList.toggle('is-off', !on('muscle'));
    figure.classList.toggle('is-isolated', on('isolate'));

    const shape = shapes.find((path) => path.dataset.part === selected);
    for (const path of shapes) path.classList.toggle('is-selected', path === shape);
    const layer = listButtons.find((button) => button.dataset.part === selected).dataset.layer;
    label.classList.toggle('is-off', !on(layer));

    const box = shape.getBBox();
    const cx = left ? 220 - (box.x + box.width / 2) : box.x + box.width / 2;
    const cy = box.y + box.height * 0.4;
    const toRight = cx < 128;
    const end = toRight ? 168 : 52;
    leader.setAttribute('d', `M${cx.toFixed(1)} ${cy.toFixed(1)}H${end}`);
    tag.setAttribute('x', toRight ? 172 : 48);
    tag.setAttribute('y', (cy + 3).toFixed(1));
    tag.setAttribute('text-anchor', toRight ? 'start' : 'end');
    tag.textContent = name.split(' ')[0];
  }

  function select(part) {
    selected = part;
    const layer = listButtons.find((button) => button.dataset.part === part).dataset.layer;
    toggles[layer].setAttribute('aria-pressed', 'true');
    paint();
  }

  root.querySelector('.atlas-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-part]');
    if (button) select(button.dataset.part);
  });
  root.querySelector('.atlas-list').addEventListener('keydown', (event) => stepFocus(event, listButtons));
  figure.addEventListener('click', (event) => {
    const shape = event.target.closest('path[data-part]');
    if (shape) select(shape.dataset.part);
  });
  for (const button of Object.values(toggles)) {
    button.addEventListener('click', () => {
      button.setAttribute('aria-pressed', String(!on(button.dataset.toggle)));
      paint();
    });
  }

  return {
    show() {
      paint();
    },
  };
}

/* ---------------------------------------------------------------- Stanza */

const TAG_POSITIONS = {
  maps: [52, 52], outdoors: [40, 128], type: [168, 34], design: [222, 92], reading: [300, 44],
  notes: [322, 120], terminal: [168, 140], cycling: [96, 92], training: [262, 150], new: [128, 152],
};

function mountStanza(root) {
  const queue = root.querySelector('#stanza-queue');
  const saves = root.querySelector('#stanza-saves');
  const search = root.querySelector('#stanza-search');
  const toast = root.querySelector('#stanza-toast');
  const queueCount = root.querySelector('#stanza-queue-count');
  const libraryCount = root.querySelector('#stanza-library-count');
  const graph = root.querySelector('#stanza-graph');
  const libraryTab = root.querySelector('[aria-controls="stanza-library"]');
  const mapTab = root.querySelector('[aria-controls="stanza-map"]');

  function counts() {
    queueCount.textContent = queue.querySelectorAll('li:not(.is-leaving)').length;
    libraryCount.textContent = saves.querySelectorAll('li[data-tags]').length;
  }

  function filter() {
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const row of saves.querySelectorAll('li[data-tags]')) {
      const haystack = `${row.textContent} ${row.dataset.tags}`.toLowerCase();
      row.hidden = !terms.every((term) => haystack.includes(term));
      if (!row.hidden) shown++;
    }
    saves.querySelector('.stanza-empty')?.remove();
    if (!shown) saves.append(el('li', 'stanza-empty', `no saves match “${search.value.trim()}”`));
  }

  function drawMap() {
    const rows = Array.from(saves.querySelectorAll('li[data-tags]'));
    const edges = svg('g', { class: 'map-edges' });
    const nodes = svg('g', { class: 'map-nodes' });
    const used = new Set();
    rows.forEach((row, i) => {
      const tags = row.dataset.tags.split(' ').filter((name) => TAG_POSITIONS[name]);
      const [sx, sy] = tags.reduce(([ax, ay], name) => [ax + TAG_POSITIONS[name][0] / tags.length, ay + TAG_POSITIONS[name][1] / tags.length], [0, 0]);
      const px = sx + ((i % 3) - 1) * 9;
      const py = sy + ((i % 2) ? 10 : -8);
      for (const name of tags) {
        used.add(name);
        edges.append(svg('line', { x1: px, y1: py, x2: TAG_POSITIONS[name][0], y2: TAG_POSITIONS[name][1], 'data-tag': name }));
      }
      const dot = svg('circle', { class: 'map-item', cx: px, cy: py, r: 2.6 });
      const tip = svg('title');
      tip.textContent = row.querySelector('.item').textContent;
      dot.append(tip);
      nodes.append(dot);
    });
    for (const name of used) {
      const [cx, cy] = TAG_POSITIONS[name];
      const group = svg('g', { class: 'map-tag', 'data-tag': name, tabindex: 0, role: 'button', 'aria-label': `Show saves tagged ${name}` });
      const text = svg('text', { x: cx, y: cy - 8 });
      text.textContent = name;
      group.append(svg('circle', { cx, cy, r: 4.5 }), text);
      nodes.append(group);
    }
    graph.replaceChildren(edges, nodes);
  }

  function highlight(name) {
    for (const line of graph.querySelectorAll('.map-edges line')) line.classList.toggle('is-lit', line.dataset.tag === name);
    for (const group of graph.querySelectorAll('.map-tag')) group.classList.toggle('is-lit', group.dataset.tag === name);
  }

  function openTag(name) {
    search.value = name;
    filter();
    libraryTab.click();
  }

  queue.addEventListener('click', (event) => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    const row = button.closest('li');
    if (row.classList.contains('is-leaving')) return;
    const item = row.querySelector('.item').textContent;
    const act = button.dataset.act;
    if (act === 'watch' || act === 'maybe') {
      const already = row.dataset.decision === act;
      if (already) delete row.dataset.decision;
      else row.dataset.decision = act;
      for (const choice of row.querySelectorAll('[data-act="watch"], [data-act="maybe"]')) {
        choice.setAttribute('aria-pressed', String(!already && choice === button));
      }
      toast.textContent = already ? 'Decision cleared' : `${button.textContent} · ${item}`;
      return;
    }
    row.classList.add('is-leaving');
    if (act === 'save') {
      const saved = el('li');
      saved.dataset.tags = `new ${row.dataset.source === 'yt' ? 'video' : 'thread'}`;
      saved.append(el('span', 'item', item), el('span', 'tags', `new · ${row.dataset.source === 'yt' ? 'YouTube' : 'X'}`));
      saves.prepend(saved);
      filter();
      drawMap();
      toast.textContent = `Saved to Library · ${item}`;
    } else {
      toast.textContent = `Skipped · ${item}`;
    }
    counts();
    setTimeout(() => {
      row.remove();
      if (!queue.children.length) queue.append(el('li', 'stanza-empty', 'Queue clear ✓  nothing left to review'));
    }, motion.matches ? 0 : 260);
  });

  search.addEventListener('input', filter);
  graph.addEventListener('pointerover', (event) => highlight(event.target.closest('.map-tag')?.dataset.tag));
  graph.addEventListener('pointerleave', () => highlight(null));
  graph.addEventListener('focusin', (event) => highlight(event.target.closest('.map-tag')?.dataset.tag));
  graph.addEventListener('click', (event) => {
    const group = event.target.closest('.map-tag');
    if (group) openTag(group.dataset.tag);
  });
  graph.addEventListener('keydown', (event) => {
    const group = event.target.closest('.map-tag');
    if (group && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openTag(group.dataset.tag);
    }
  });
  mapTab.addEventListener('click', drawMap);

  counts();
  drawMap();
  return {};
}

/* ---------------------------------------------------------------- shared */

export function mountDemos(preview) {
  // Tabs inside a sample: click, or press its number while the sample has focus.
  preview.addEventListener('click', (event) => {
    const button = event.target.closest('.demo-tabs button');
    if (!button) return;
    const group = Array.from(button.closest('.demo-tabs').querySelectorAll('button'));
    press(group, button);
    for (const tab of group) document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== button;
  });
  preview.addEventListener('keydown', (event) => {
    if (event.target.matches('input') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!/^[1-9]$/.test(event.key)) return;
    const demo = event.target.closest('.demo');
    const tab = demo?.querySelectorAll('.demo-tabs button')[Number(event.key) - 1];
    if (!tab) return;
    event.preventDefault();
    tab.click();
  });

  const controllers = {
    'demo-t3oxide': mountT3oxide(preview.querySelector('#demo-t3oxide')),
    'demo-ytfast': mountYtfast(preview.querySelector('#demo-ytfast')),
    'demo-nodevelo': mountNodeVelo(preview.querySelector('#demo-nodevelo')),
    'demo-atlas': mountAtlas(preview.querySelector('#demo-atlas')),
    'demo-stanza': mountStanza(preview.querySelector('#demo-stanza')),
  };
  let active = null;

  return {
    show(id) {
      if (active === id) return;
      controllers[active]?.hide?.();
      active = id;
      controllers[id]?.show?.();
    },
  };
}
