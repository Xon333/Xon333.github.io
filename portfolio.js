import { mountDemos, stepFocus } from './demos.js';

const list = document.querySelector('.project-list');
const preview = document.querySelector('.project-preview');
const previewName = document.querySelector('#project-name');
const openProject = document.querySelector('#project-open');
const privacyLink = document.querySelector('#project-privacy');
const position = document.querySelector('#project-position');
const kind = document.querySelector('#project-kind');

// Links stay as the no-script fallback; with script, each row selects a live preview.
const projects = Array.from(list.querySelectorAll('a'), (link, index) => {
  const button = document.createElement('button');
  const panel = document.querySelector(`#demo-${link.dataset.project}`);
  button.type = 'button';
  button.textContent = link.textContent;
  button.dataset.kind = link.dataset.kind;
  button.setAttribute('aria-controls', panel.id);
  button.setAttribute('aria-pressed', String(index === 0));
  link.replaceWith(button);
  return { button, panel, href: link.getAttribute('href'), name: link.textContent };
});

const demos = mountDemos(preview);
let selected = projects[0];

function selectProject(project) {
  if (project === selected) return;

  selected.button.setAttribute('aria-pressed', 'false');
  selected.panel.hidden = true;
  project.button.setAttribute('aria-pressed', 'true');
  project.panel.hidden = false;
  previewName.textContent = project.name;
  openProject.href = project.href;
  openProject.setAttribute('aria-label', `Open ${project.name}`);
  privacyLink.hidden = project.href !== '/stanza/';
  position.textContent = `${projects.indexOf(project) + 1}/${projects.length}`;
  kind.textContent = project.button.dataset.kind;
  selected = project;
  demos.show(project.panel.id);
}

// Only focused lists take arrow keys; the page never captures the wheel or touch scrolling.
const projectButtons = projects.map(({ button }) => button);
list.addEventListener('keydown', (event) => {
  stepFocus(event, projectButtons);
});

for (const project of projects) {
  project.button.addEventListener('click', () => selectProject(project));
}

document.querySelector('.terminal-status').hidden = false;
demos.show(selected.panel.id);
