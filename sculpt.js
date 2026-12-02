// The fixed frame gives each slab a stable pointer origin as its surface turns.
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
let slabs = [];
let frame = 0;
let lastTime = 0;

function draw(time) {
  const blend = 1 - Math.exp(-Math.min(time - lastTime, 50) / 135);
  lastTime = time;
  frame = 0;
  let moving = false;
  for (const slab of slabs) {
    for (const [axis, target] of [['x', slab.toX], ['y', slab.toY]]) {
      const delta = target - slab[axis];
      slab[axis] += Math.abs(delta) < 0.001 ? delta : delta * blend;
    }
    const { element, x, y, strength } = slab;
    element.style.setProperty('--tilt-x', `${(-y * strength).toFixed(3)}deg`);
    element.style.setProperty('--tilt-y', `${(x * strength * 1.3).toFixed(3)}deg`);
    element.style.setProperty('--glare-x', `${(47 + 55 * x).toFixed(2)}%`);
    element.style.setProperty('--glare-y', `${(24 + 55 * y).toFixed(2)}%`);
    element.style.setProperty('--rim-angle', `${(145 + 90 * x - 65 * y).toFixed(2)}deg`);
    moving ||= x !== slab.toX || y !== slab.toY;
  }
  if (moving) frame = requestAnimationFrame(draw);
}

function schedule() {
  if (!frame) {
    lastTime = performance.now();
    frame = requestAnimationFrame(draw);
  }
}

function aim(event) {
  if (motion.matches || !finePointer.matches || event.pointerType !== 'mouse') return;
  for (const slab of slabs) {
    const box = slab.element.getBoundingClientRect();
    slab.toX = Math.max(-1, Math.min(1, 2 * (event.clientX - box.left) / box.width - 1));
    slab.toY = Math.max(-1, Math.min(1, 2 * (event.clientY - box.top) / box.height - 1));
  }
  schedule();
}

function release() {
  for (const slab of slabs) {
    slab.toX = slab.toY = 0;
    if (motion.matches || !finePointer.matches) slab.x = slab.y = 0;
  }
  schedule();
}

export function mountSculpt(signal) {
  slabs = Array.from(document.querySelectorAll('[data-sculpt]'), (element) => ({
    element, strength: Number(element.dataset.sculpt) || 3, x: 0, y: 0, toX: 0, toY: 0,
  }));
  window.addEventListener('pointermove', aim, { passive: true, signal });
  document.documentElement.addEventListener('pointerleave', release, { signal });
  window.addEventListener('blur', release, { signal });
  motion.addEventListener('change', release, { signal });
  finePointer.addEventListener('change', release, { signal });
  release();
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    slabs = [];
  }, { once: true });
}
