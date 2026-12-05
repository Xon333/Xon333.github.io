import { mountLamina, mountMagi, mountT3oxide, offsetItem } from './demos.js';

export function mountPortfolio() {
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
    'demo-lamina': mountLamina(document.querySelector('#demo-lamina')),
    'demo-magi': mountMagi(document.querySelector('#demo-magi')),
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
    openProject.title = `Open ${project.name}`;
    openProject.setAttribute('aria-label', openProject.title);
    position.textContent = `${projects.indexOf(project) + 1}/${projects.length}`;
    selected = project;
    demos[project.panel.id].show();
  }

  for (const project of projects) {
    project.button.addEventListener('click', () => selectProject(project));
  }

  function navigateProjects(event) {
    const { target, key } = event;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (target.closest?.('input, textarea, select') || target.isContentEditable) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    event.preventDefault();

    const demo = demos[selected.panel.id];
    const inDemo = selected.panel.contains(target);
    const project = projects.find(({ button }) => button === target) ?? selected;
    if (key === 'ArrowLeft') {
      selected.button.focus();
    } else if (key === 'ArrowRight') {
      if (!inDemo) {
        selectProject(project);
        demos[project.panel.id].focusItem();
      } else if (selected.panel.id === 'demo-t3oxide') {
        selected.panel.querySelector('.tui-panes [aria-pressed="true"]').focus();
      } else if (selected.panel.id === 'demo-magi') {
        demo.focusItem();
      }
    } else {
      const step = key === 'ArrowDown' ? 1 : -1;
      if (inDemo) {
        demo.focusItem(step);
      } else {
        const next = offsetItem(projects, project, step);
        selectProject(next);
        next.button.focus();
      }
    }
  }

  document.querySelector('.terminal-status').hidden = false;
  position.textContent = `1/${projects.length}`;
  demos[selected.panel.id].show();
  return navigateProjects;
}
