const stage = document.querySelector('.terminal-stage');
const terminal = stage.querySelector('.terminal');
const list = terminal.querySelector('.project-list');
const projects = Array.from(list.querySelectorAll('a'));
const previewName = document.querySelector('#project-name');
const description = document.querySelector('#project-description');
const tags = document.querySelector('#project-tags');
const path = document.querySelector('#project-path');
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
    position.textContent = `${projects.indexOf(project) + 1}/${projects.length}`;
  }
  status.textContent = input;
}

for (const project of projects) {
  project.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch') return;
    hovered = project;
    select(project, 'Pointer');
  });

  project.addEventListener('pointerleave', () => {
    if (hovered !== project) return;
    hovered = null;
    const focused = document.activeElement;
    if (projects.includes(focused)) {
      select(focused, 'Focus');
    } else {
      select(projects[0], 'Ready');
    }
  });

  project.addEventListener('focus', () => select(project, 'Focus'));
}

list.addEventListener('focusout', (event) => {
  if (projects.includes(event.relatedTarget)) return;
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
