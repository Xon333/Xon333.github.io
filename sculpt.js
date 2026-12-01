// Tilt obsidian slabs toward a fine pointer and swing their rim light with it.
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const slabs = document.querySelectorAll('[data-sculpt]');

function reset(slab) {
  for (const property of ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y', '--rim-angle']) {
    slab.style.removeProperty(property);
  }
}

let frame = 0;
let latest;

function update() {
  frame = 0;
  for (const slab of slabs) {
    const box = slab.getBoundingClientRect();
    const x = Math.min(Math.max((latest.clientX - box.left) / box.width, -0.25), 1.25);
    const y = Math.min(Math.max((latest.clientY - box.top) / box.height, -0.25), 1.25);
    const strength = Number(slab.dataset.sculpt) || 3;
    slab.style.setProperty('--tilt-x', `${((0.5 - y) * strength).toFixed(2)}deg`);
    slab.style.setProperty('--tilt-y', `${((x - 0.5) * strength * 1.4).toFixed(2)}deg`);
    slab.style.setProperty('--glare-x', `${(x * 100).toFixed(1)}%`);
    slab.style.setProperty('--glare-y', `${(y * 100).toFixed(1)}%`);
    const angle = Math.atan2(y - 0.5, x - 0.5) * 180 / Math.PI + 90;
    slab.style.setProperty('--rim-angle', `${angle.toFixed(0)}deg`);
  }
}

window.addEventListener('pointermove', (event) => {
  if (motion.matches || !finePointer.matches || event.pointerType !== 'mouse') return;
  latest = event;
  if (!frame) frame = requestAnimationFrame(update);
}, { passive: true });

function resetScene() {
  cancelAnimationFrame(frame);
  frame = 0;
  slabs.forEach(reset);
}

document.documentElement.addEventListener('pointerleave', resetScene);
window.addEventListener('blur', resetScene);
motion.addEventListener('change', resetScene);
finePointer.addEventListener('change', resetScene);
