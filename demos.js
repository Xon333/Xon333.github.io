// Interactive previews for the project terminal. All data is sample data.
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, motion.matches ? 0 : ms));

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function press(buttons, active) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
}

export function offsetItem(items, current, step) {
  return items[(items.indexOf(current) + step + items.length) % items.length];
}

/* ---------------------------------------------------------------- t3oxide */

const THREADS = {
  release: {
    suggestion: 'Add the install steps to the release notes',
    log: [
      { who: 'you', text: 'Check the release candidate and prepare the handoff.' },
      { who: 'agent', title: 'Phase 3 release candidate ready', text: 'Drafts and recoverable image attachments survived a restart. The install notes need review.', checks: [['done', 'Release build'], ['done', 'Workspace smoke test']] },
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
    reply: { who: 'agent', text: 'F3 Threads, F6 Hide context and F1 Actions now match the guide.' },
  },
  packaging: {
    suggestion: 'Show me the log',
    log: [
      { who: 'agent', title: 'Packaging check failed', error: ['$ cargo deb', 'error: missing `license` in', '       [package.metadata.deb]'], question: { text: 'Add the license field and rerun?', options: ['Fix and rerun', 'Leave it'] } },
    ],
    answers: {
      'Fix and rerun': { who: 'agent', title: 'Package built', checks: [['done', 'Add license = "MIT"'], ['done', 'cargo deb'], ['done', 't3oxide_0.11.0_amd64.deb']] },
      'Leave it': { who: 'agent', text: 'Left as is. The check stays red until the field is added.' },
    },
    reply: { who: 'agent', text: 'The manifest has no license field for the .deb target.' },
  },
  notes: {
    suggestion: 'Mention the Phase 3 shortcuts',
    log: [
      { who: 'agent', title: 'Release notes drafted', bullets: ['A 32-column right rail shows thread context.', 'Type @file to find files with fuzzy completion.', 'Open optional leaf reviews in a Rex float.'], question: { text: 'Publish these notes with the release?', options: ['Publish', 'Hold'] } },
    ],
    answers: {
      Publish: { who: 'agent', title: 'Published', text: 'Notes attached to v0.11.0.' },
      Hold: { who: 'agent', text: 'Holding. The draft stays here for later.' },
    },
    reply: { who: 'agent', text: 'Added F3 Threads, F6 Hide context and F1 Actions to the notes.' },
  },
  build: {
    suggestion: 'Run it again',
    log: [
      { who: 'you', text: 'Verify the build on the release profile.' },
      { who: 'agent', title: 'Build verified', meter: [['Rust tests', 1, '255 passed'], ['Node tests', 1, '299 passed'], ['clippy', 1, '0 warnings'], ['smoke', 1, '3 / 3'], ['bench', 0.82, '−4% startup']] },
    ],
    reply: { who: 'agent', title: 'Verified again', text: '255 Rust tests and 299 Node tests passed.' },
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

export function mountT3oxide(root) {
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
    if (!activity.hidden) showActivity();
  });

  function render() {
    const thread = threads[current];
    // Keep recent turns together. Earlier messages can be expanded in the log.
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
    focusItem(step = 0) {
      const currentButton = buttons.includes(document.activeElement) ? document.activeElement
        : buttons.find((button) => button.dataset.thread === current);
      const next = offsetItem(buttons, currentButton, step);
      select(next);
      (selectThread.getClientRects().length ? selectThread : next).focus();
    },
    show() {
      if (started) return;
      started = true;
      finishDocs();
    },
  };
}

/* ---------------------------------------------------------------- Lamina */

const PARTS = {
  humerus: ['Humerus', 'skeletal system', 'Its distal end meets radius and ulna at the elbow.'],
  radius: ['Radius', 'skeletal system', 'Rolls around the ulna to turn the palm.'],
  ulna: ['Ulna', 'skeletal system', 'The olecranon forms the point of the elbow.'],
  biceps: ['Biceps brachii', 'muscular system', 'Flexes the elbow and turns the palm up.'],
  brachialis: ['Brachialis', 'muscular system', 'Main elbow flexor, deep to the biceps.'],
  triceps: ['Triceps brachii', 'muscular system', 'Straightens the elbow.'],
};

export function mountLamina(root) {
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
    const [name, system, note] = PARTS[selected];
    root.querySelector('#atlas-name').textContent = name;
    root.querySelector('#atlas-system').textContent = system;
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
    focusItem(step = 0) {
      const current = listButtons.includes(document.activeElement) ? document.activeElement
        : listButtons.find((button) => button.dataset.part === selected);
      const next = offsetItem(listButtons, current, step);
      if (step) select(next.dataset.part);
      next.focus();
    },
    show() {
      paint();
    },
  };
}

/* ---------------------------------------------------------------- Magi */

const MAGI_POOLS = {
  'reasoning-large': [['pool-east', 12, '38m'], ['pool-west', 72], ['pool-burst', 0, '2h 14m'], ['pool-spare', null]],
  'synthesis-pro': [['pool-west', 0, '52m'], ['pool-east', 0, '1h 6m']],
  'fast-worker': [['pool-burst', null], ['pool-spare', null]],
};

const MAGI_COMMANDS = {
  'magi-pin': 'magi pin --json',
  'magi-quota': 'magi quota --json',
  'magi-route': 'magi route validate --json',
};

const MAGI_TARGET = { project: 'sample/app', host: 'runner-a', path: '/workspace/app', hub: 'release' };
const MAGI_ROUTES = {
  valid: { note: 'The target matches the registered route and active hub.' },
  wrong_host: { host: 'runner-b', note: 'The route requires runner-a.' },
  unregistered_root: { path: '/workspace/draft', note: 'No registered root or worktree matches this path.' },
  wrong_hub: { hub: 'review', note: 'The release hub owns this route.' },
};

export function mountMagi(root) {
  const cores = Array.from(root.querySelectorAll('.magi-cores button'));
  const panes = Array.from(root.querySelectorAll('.magi-pane'));
  const command = root.querySelector('#magi-command');
  let core = cores[0];
  let pane = panes[0];

  function selectCore(button) {
    core = button;
    pane = panes.find((section) => section.id === core.getAttribute('aria-controls'));
    press(cores, core);
    for (const section of panes) section.hidden = section !== pane;
    command.textContent = MAGI_COMMANDS[pane.id];
  }

  for (const button of cores) button.addEventListener('click', () => selectCore(button));

  const headLabel = root.querySelector('#magi-head');
  const pinnedLabel = root.querySelector('#magi-pinned-head');
  const pinState = root.querySelector('#magi-pin-state');
  const staleNote = root.querySelector('#magi-stale-note');
  let head = Number.parseInt(headLabel.textContent, 16);
  let pinnedHead = head;
  let seq = 1;

  function renderPin(status = 'FINAL') {
    const stale = head !== pinnedHead;
    headLabel.textContent = head.toString(16);
    headLabel.classList.toggle('is-stale', stale);
    pinnedLabel.textContent = pinnedHead.toString(16);
    pinState.textContent = stale ? 'REFUSED · stale_head' : `${status} · seq ${seq}`;
    pinState.classList.toggle('is-stale', stale);
    staleNote.hidden = !stale;
  }

  root.querySelector('#magi-commit').addEventListener('click', () => {
    head += 0x11ac7;
    renderPin();
  });
  root.querySelector('#magi-repin').addEventListener('click', () => {
    if (pinnedHead === head) return;
    pinnedHead = head;
    seq += 1;
    renderPin();
  });
  root.querySelector('#magi-replay').addEventListener('click', () => renderPin('REPLAYED'));

  const model = root.querySelector('#magi-model');
  const pools = root.querySelector('#magi-pools');
  const recommendation = root.querySelector('#magi-recommendation');

  function renderQuota() {
    const ranked = [...MAGI_POOLS[model.value]].sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
    const [instance, headroom] = ranked[0];
    if (headroom === null) {
      recommendation.textContent = 'status: unknown → quota unavailable';
    } else if (headroom === 0) {
      recommendation.textContent = 'status: exhausted → defer until reset';
    } else {
      recommendation.textContent = `status: ok → ${instance}`;
    }
    pools.replaceChildren(...ranked.map(([name, remaining, reset]) => {
      const state = remaining === null ? 'unknown' : remaining === 0 ? 'exhausted' : 'ok';
      const row = el('li', 'magi-pool');
      const bar = el('span', 'meter-bar');
      bar.setAttribute('aria-hidden', 'true');
      bar.style.setProperty('--fill', (remaining ?? 0) / 100);
      row.dataset.state = state;
      const reading = el('span', 'magi-quota-state',
        remaining === null ? 'unknown' : `${state} · ${remaining}%`);
      if (reset) reading.append(el('small', 'magi-reset', `resets ${reset}`));
      row.append(el('code', '', name), bar, reading);
      return row;
    }));
  }

  model.addEventListener('change', renderQuota);
  renderQuota();

  const routes = Array.from(root.querySelectorAll('[data-route]'));
  const modes = Array.from(root.querySelectorAll('[data-mode]'));
  const targetLabels = Object.keys(MAGI_TARGET).map((field) => [field, root.querySelector(`#magi-route-${field}`)]);
  const verdict = root.querySelector('#magi-route-verdict');
  const reason = root.querySelector('#magi-route-reason');
  const blockedLabel = root.querySelector('#magi-route-blocked');
  const routeNote = root.querySelector('#magi-route-note');
  let route = 'valid';
  let mode = 'enforce';

  function renderRoute() {
    const scenario = MAGI_ROUTES[route];
    for (const [field, label] of targetLabels) label.textContent = scenario[field] ?? MAGI_TARGET[field];
    const refused = route !== 'valid';
    const blocked = refused && mode === 'enforce';
    verdict.textContent = refused ? `REFUSE · ${blocked ? 'BLOCKED' : 'SHADOW'}` : 'ALLOW';
    verdict.classList.toggle('is-refused', refused);
    reason.hidden = !refused;
    reason.textContent = refused ? route : '';
    blockedLabel.textContent = `blocked: ${blocked}`;
    routeNote.textContent = scenario.note;
  }

  function selectRoute(button) {
    route = button.dataset.route;
    press(routes, button);
    renderRoute();
  }

  for (const button of routes) button.addEventListener('click', () => selectRoute(button));
  for (const button of modes) button.addEventListener('click', () => {
    mode = button.dataset.mode;
    press(modes, button);
    renderRoute();
  });
  renderRoute();

  return {
    focusItem(step = 0) {
      const target = document.activeElement;
      if (!step) {
        (target === core ? pane.querySelector('button, select') : core).focus();
      } else if (pane.contains(target)) {
        const controls = Array.from(pane.querySelectorAll('button, select'));
        const next = offsetItem(controls, target, step);
        if (routes.includes(next)) selectRoute(next);
        next.focus();
      } else {
        const next = offsetItem(cores, core, step);
        selectCore(next);
        next.focus();
      }
    },
    show() {
      selectCore(core);
    },
  };
}
