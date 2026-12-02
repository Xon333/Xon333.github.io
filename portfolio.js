import './sculpt.js';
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

// Arrow shortcuts apply only inside the project list or its demo.
const projectButtons = projects.map(({ button }) => button);
for (const project of projects) {
  project.button.addEventListener('click', () => selectProject(project));
  project.button.addEventListener('keydown', (event) => {
    if (stepFocus(event, projectButtons)) return;
    if (event.key !== 'ArrowRight' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    selectProject(project);
    demos[project.panel.id].focusItem();
  });
  project.panel.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.matches('input, textarea') || event.target.isContentEditable) return;
    event.preventDefault();
    project.button.focus();
  });
}

document.querySelector('.terminal-status').hidden = false;
position.textContent = `1/${projects.length}`;
demos[selected.panel.id].show();
