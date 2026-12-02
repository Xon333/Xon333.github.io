import { mountAtlas, mountT3oxide, stepFocus } from './demos.js';

const list = document.querySelector('.project-list');
const previewName = document.querySelector('#project-name');
const openProject = document.querySelector('#project-open');
const position = document.querySelector('#project-position');

// Links stay as the no-script fallback; with script, each row selects a live preview.
const projects = Array.from(list.querySelectorAll('a'), (link, index) => {
  const button = document.createElement('button');
  const panel = document.querySelector(`#demo-${link.dataset.project}`);
  button.type = 'button';
  button.textContent = link.textContent;
  button.setAttribute('aria-controls', panel.id);
  button.setAttribute('aria-pressed', String(index === 0));
  link.replaceWith(button);
  return { button, panel, href: link.getAttribute('href'), name: link.textContent };
});

const demos = {
  'demo-t3oxide': mountT3oxide(document.querySelector('#demo-t3oxide')),
  'demo-atlas': mountAtlas(document.querySelector('#demo-atlas')),
};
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
  position.textContent = `${projects.indexOf(project) + 1}/${projects.length}`;
  selected = project;
  demos[project.panel.id].show();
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
position.textContent = `1/${projects.length}`;
demos[selected.panel.id].show();
