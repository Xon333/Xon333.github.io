const terminal = document.querySelector('.terminal');
const list = terminal.querySelector('.project-list');
const projects = Array.from(list.querySelectorAll('a'));
const stanza = list.querySelector('[href="/stanza/"]');
const previewName = document.querySelector('#project-name');
const description = document.querySelector('#project-description');
const tags = document.querySelector('#project-tags');
const path = document.querySelector('#project-path');
const privacyFields = terminal.querySelectorAll('[data-privacy-field]');
const privacyLink = document.querySelector('#project-privacy');
const position = document.querySelector('#project-position');
const status = document.querySelector('#selection-status');

let selected = projects[0];
let hovered = null;
let wheelDistance = 0;
let wheelStepped = false;
let wheelIdle;

terminal.querySelector('.keyboard-help').hidden = false;

function select(project, input) {
  if (project !== selected) {
    selected.removeAttribute('data-selected');
    project.setAttribute('data-selected', '');
    selected = project;
    const href = project.getAttribute('href');
    previewName.textContent = project.querySelector('.project-name').textContent;
    description.textContent = project.dataset.description;
    tags.textContent = project.dataset.tags;
    path.textContent = href.replace(/^https:\/\//, '');
    for (const field of privacyFields) field.hidden = project !== stanza;
    position.textContent = `${projects.indexOf(project) + 1}/${projects.length}`;
  }
  status.textContent = input;
}

function restoreSelection() {
  const focused = document.activeElement;
  if (focused === privacyLink) {
    select(stanza, 'Focus');
  } else if (projects.includes(focused)) {
    select(focused, 'Focus');
  } else {
    select(projects[0], 'Ready');
  }
}

for (const project of projects) {
  project.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch') return;
    hovered = project;
    if (document.activeElement !== privacyLink) select(project, 'Pointer');
  });

  project.addEventListener('pointerleave', (event) => {
    if (hovered !== project) return;
    // Keep the readout open while the pointer crosses to the privacy link.
    if (project === stanza && terminal.contains(event.relatedTarget)) return;
    hovered = null;
    restoreSelection();
  });

  project.addEventListener('focus', () => select(project, 'Focus'));
}

terminal.addEventListener('pointerleave', () => {
  if (hovered !== stanza) return;
  hovered = null;
  restoreSelection();
});

privacyLink.addEventListener('focus', () => select(stanza, 'Focus'));

terminal.addEventListener('focusout', (event) => {
  if (event.relatedTarget === privacyLink || projects.includes(event.relatedTarget)) return;
  select(hovered ?? projects[0], hovered ? 'Pointer' : 'Ready');
});

function nextProject(project, step) {
  const index = projects.indexOf(project);
  return projects[(index + step + projects.length) % projects.length];
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const focused = document.activeElement;
  if (focused !== document.body && !projects.includes(focused)) return;

  event.preventDefault();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  nextProject(focused === document.body ? selected : focused, step).focus();
});

window.addEventListener('wheel', (event) => {
  const mode = event.deltaMode;
  if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

  // Step once per gesture and let its momentum finish before accepting another.
  clearTimeout(wheelIdle);
  wheelIdle = setTimeout(() => {
    wheelDistance = 0;
    wheelStepped = false;
  }, 160);
  if (wheelStepped) return;

  const pixelsPerUnit = mode === WheelEvent.DOM_DELTA_LINE ? 16
    : mode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight
    : 1;
  wheelDistance += event.deltaY * pixelsPerUnit;
  if (Math.abs(wheelDistance) < 24) return;

  wheelStepped = true;
  hovered = null;
  const project = nextProject(selected, Math.sign(wheelDistance));
  const focused = document.activeElement;
  if (projects.includes(focused) || focused === privacyLink) project.focus({ preventScroll: true });
  select(project, 'Scroll');
}, { passive: true });
