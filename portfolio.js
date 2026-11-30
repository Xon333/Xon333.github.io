const stage = document.querySelector('.terminal-stage');
const terminal = stage.querySelector('.terminal');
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
const tilt = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

let selected = projects[0];
let hovered = null;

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

document.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const focused = document.activeElement;
  if (focused !== document.body && !projects.includes(focused)) return;

  event.preventDefault();
  const current = projects.indexOf(focused === document.body ? selected : focused);
  const step = event.key === 'ArrowDown' ? 1 : -1;
  projects[(current + step + projects.length) % projects.length].focus();
});

function resetTilt() {
  terminal.style.removeProperty('--tilt-x');
  terminal.style.removeProperty('--tilt-y');
}

stage.addEventListener('pointermove', (event) => {
  if (!tilt.matches || event.pointerType !== 'mouse') return;
  // Layout measurements stay fixed as the glass tilts.
  const bounds = stage.getBoundingClientRect();
  const x = (event.clientX - bounds.left - terminal.offsetLeft) / terminal.offsetWidth - 0.5;
  const y = (event.clientY - bounds.top - terminal.offsetTop) / terminal.offsetHeight - 0.5;
  if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) {
    resetTilt();
    return;
  }
  terminal.style.setProperty('--tilt-x', `${y * -4}deg`);
  terminal.style.setProperty('--tilt-y', `${x * 4}deg`);
});

stage.addEventListener('pointerleave', resetTilt);
