import { mountPortfolio } from './portfolio.js?passage';
import { mountSculpt } from './sculpt.js?passage';

const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec3 uPointer;
uniform float uTravel;
uniform float uGlow;
uniform sampler2D uObsidian;
out vec4 pixel;

// A fractured plane. Interpolate three corners and keep the exact face slope
// so large faces stay flat and their intersections catch a hard grazing light.
float sampleCorner(vec2 p) {
  vec3 h = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  h += dot(h, h.yxz + 33.33);
  return fract((h.x + h.y) * h.z);
}

vec3 fracture(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 corner = step(1.0, f.x + f.y) * vec2(1.0);
  float a = sampleCorner(cell + corner);
  vec2 slope = (vec2(sampleCorner(cell + vec2(1, 0)), sampleCorner(cell + vec2(0, 1))) - a);
  if (corner.x > 0.5) slope = -slope.yx;
  return vec3(a + dot(f - corner, slope), slope);
}

// Each pair gives the left and right edges at a fixed section of the cleft.
// Intersect the ray with those planes so the outline and all its seams share
// one world position when the eye advances. The outer sections extend to infinity.
float bankHit(vec3 eye, vec3 ray, float bank) {
  const float cuts[5] = float[5](-4.2, -1.6, 0.35, 2.4, 5.8);
  const vec2 edges[5] = vec2[5](vec2(-1.6, 1.0), vec2(-0.74, 1.72),
    vec2(-1.42, 0.92), vec2(-1.70, 0.76), vec2(-0.84, 1.62));
  float section = eye.y + 0.24 * eye.z;
  float rate = ray.y + 0.24;
  float distance = 32.0;
  for (int i = 0; i < 6; ++i) {
    int a = max(i - 1, 0), b = min(i, 4);
    int side = bank < 0.0 ? 0 : 1;
    float edge = mix(bank * 1.12, edges[a][side], 0.375);
    float slope = 0.375 * (edges[b][side] - edges[a][side]) / max(cuts[b] - cuts[a], 0.01);
    float taper = bank * 0.045;
    float closing = ray.x - slope * rate + taper;
    if (bank * closing <= 0.0001) continue;
    float t = (edge + slope * (section - cuts[a]) - taper * eye.z - eye.x) / closing;
    float hitSection = section + t * rate;
    if (t > 0.0 && (i == 0 || hitSection >= cuts[a]) && (i == 5 || hitSection <= cuts[b]))
      distance = min(distance, t);
  }
  return distance;
}

void main() {
  vec2 viewport = gl_FragCoord.xy / uResolution;
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
  vec2 ray = (viewport - vec2(0.48, 0.54)) * aspect * 1.65;
  vec2 look = (uPointer.xy - 0.5) * uPointer.z;

  // Look down a cleft. The opposite banks recede to a common vanishing line.
  vec2 across = vec2(0.88, 0.475);
  vec2 along = vec2(-across.y, across.x);
  vec3 direction = vec3(dot(ray, across), dot(ray, along), 1.0);
  vec3 eye = vec3(dot(look, across) * 0.065, dot(look, along) * 0.07, uTravel);
  float left = bankHit(eye, direction, -1.0);
  float right = bankHit(eye, direction, 1.0);
  float distanceToWall = min(left, right);
  float bank = left < right ? -1.0 : 1.0;
  vec2 hit = eye.yz + direction.yz * distanceToWall;

  // Anchor the stepped relief to the stone, including its displacement.
  mat2 bedding = mat2(2.64, 0.72, -1.02, 2.08);
  vec2 bankOffset = vec2(bank * 7.24, 0.0);
  float relief = fracture(bedding * (bankOffset + hit) * 0.68).x;
  vec2 bed = bedding * (bankOffset + hit * (0.88 + relief * 0.22));
  vec3 plates = fracture(bed * 0.68);
  vec3 chips = fracture(bed * 2.4 + plates.x * 0.6);
  vec2 grainUV = bed * vec2(0.17, 0.28);
  vec2 texel = 1.0 / vec2(textureSize(uObsidian, 0));
  float grain = texture(uObsidian, grainUV).g;
  vec2 ridges = vec2(texture(uObsidian, grainUV + vec2(texel.x, 0.0)).g,
                     texture(uObsidian, grainUV + vec2(0.0, texel.y)).g) - grain;
  vec3 normal = normalize(vec3(plates.yz + 0.34 * chips.yz + 3.2 * ridges, 0.68));
  vec3 light = normalize(vec3(-0.72 + look.x * 0.95, 0.62 + look.y * 0.75, 0.24));
  float grazing = max(dot(normal, light), 0.0);
  float glint = pow(grazing, 5.0);
  vec3 rock = mix(vec3(0.043, 0.043, 0.039), vec3(0.202, 0.204, 0.192),
                  0.60 * grazing + 0.24 * plates.x + 0.16 * grain);
  rock *= 0.56 + 2.7 * grain;
  rock += vec3(0.25, 0.25, 0.227) * glint * (0.45 + grain);

  // Fold a ribbon of ore through the strata. Chips split the mineral into
  // translucent faces, with a bright lip on just one side of each ribbon.
  float strata = bed.y * 0.45 + bed.x * 0.27 + plates.x * 1.10 + chips.x * 0.15 + grain * 0.09;
  float seam = fract(strata) - 0.5;
  float aa = clamp(fwidth(strata), 0.001, 0.045);
  float width = 0.012 + 0.085 * pow(plates.x, 2.0);
  float vein = 1.0 - smoothstep(width, width + aa, abs(seam));
  float lip = 1.0 - smoothstep(0.002, 0.004 + aa, abs(seam + width * 0.62));
  float hairline = 1.0 - smoothstep(0.002, 0.003 + aa, abs(seam - 0.115 - chips.x * 0.08));
  vec3 crystal = fracture(bed * vec2(6.4, 12.0));
  float flash = pow(clamp(0.5 + dot(crystal.yz, light.xy) * 0.65, 0.0, 1.0), 3.0);
  vec3 ore = mix(vec3(0.045, 0.58, 0.34), vec3(0.32, 0.80, 0.58), smoothstep(0.3, 0.8, chips.x));
  float lode = smoothstep(0.20, 0.60, plates.x + 0.12 * chips.x);
  rock += ore * lode * (vein * (0.14 + 0.65 * flash) + 0.56 * lip + 0.18 * hairline);
  rock += vec3(0.68, 0.88, 0.72) * vein * lode * pow(flash, 4.0);
  // Light transmits through the seams and into a narrow band of their host stone.
  float shoulder = 1.0 - smoothstep(width, width + 0.08, abs(seam));
  rock += uGlow * lode * vec3(0.18, 0.64, 0.31) * (0.68 * vein + 0.46 * lip + 0.17 * shoulder);

  float haze = exp(-0.185 * distanceToWall) * (1.0 - smoothstep(13.0, 27.0, distanceToWall));
  vec3 air = vec3(0.008, 0.011, 0.009);
  pixel = vec4(mix(air, rock, haze), 1.0);
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  console.warn('Obsidian shader could not link.', gl.getProgramInfoLog(program));
  gl.deleteProgram(program);
  return null;
}

function mountObsidian(canvas, initialDepth) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;

  const image = new Image();
  const pointer = [0.5, 0.5, 0];
  const target = [...pointer];
  let resolution;
  let pointerUniform;
  let travelUniform;
  let glowUniform;
  let travel = initialDepth;
  let glow = 0;
  let frame = 0;
  let canDraw = false;
  let lastDraw = 0;

  function schedule() {
    if (canDraw && !frame) frame = requestAnimationFrame(draw);
  }

  function draw(time) {
    frame = 0;
    const elapsed = time - lastDraw;
    if (elapsed < 1000 / 30) {
      schedule();
      return;
    }
    lastDraw = time;

    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    // Keep fine detail on mobile while bounding the work of each full-screen draw.
    const scale = Math.min(devicePixelRatio, 1.25, Math.sqrt(1500000 / (width * height)));
    const pixelsWide = Math.round(width * scale);
    const pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }

    let moving = false;
    const blend = 1 - Math.exp(-Math.min(elapsed, 50) / 60);
    for (let i = 0; i < pointer.length; i++) {
      const difference = target[i] - pointer[i];
      pointer[i] += motion.matches || Math.abs(difference) < 0.003
        ? difference
        : difference * blend;
      moving ||= pointer[i] !== target[i];
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform3fv(pointerUniform, pointer);
    gl.uniform1f(travelUniform, travel);
    gl.uniform1f(glowUniform, glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.toggleAttribute('data-rendered', true);
    if (moving) schedule();
  }

  function initialize() {
    if (!image.naturalWidth || gl.isContextLost()) return;

    const program = createProgram(gl);
    if (!program) return;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'uObsidian'), 0);
    resolution = gl.getUniformLocation(program, 'uResolution');
    pointerUniform = gl.getUniformLocation(program, 'uPointer');
    travelUniform = gl.getUniformLocation(program, 'uTravel');
    glowUniform = gl.getUniformLocation(program, 'uGlow');
    canDraw = true;
    schedule();
  }

  function resetPointer() {
    target[0] = 0.5;
    target[1] = 0.5;
    target[2] = 0;
    schedule();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    canDraw = false;
    canvas.removeAttribute('data-rendered');
  });
  canvas.addEventListener('webglcontextrestored', initialize);
  window.addEventListener('resize', schedule);
  window.addEventListener('pointermove', (event) => {
    if (motion.matches || event.pointerType !== 'mouse') return;
    target[0] = event.clientX / canvas.clientWidth;
    target[1] = 1 - event.clientY / canvas.clientHeight;
    target[2] = 1;
    schedule();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', resetPointer);
  motion.addEventListener('change', resetPointer);
  image.addEventListener('load', initialize, { once: true });
  image.src = new URL('./assets/obsidian-bg.webp', import.meta.url);
  return (depth, lift) => {
    if (travel === depth && glow === lift) return;
    travel = depth;
    glow = lift;
    schedule();
  };
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const productDepth = 0.64;
const duration = 1120;
const swapAt = 0.31;
const clamp = (n) => Math.min(1, Math.max(0, n));
const foreground = ':scope > :is(header, main, footer, .cavern-shards)';

function readPage(doc) {
  return {
    nodes: Array.from(doc.body.querySelectorAll(foreground)),
    className: doc.body.className,
    title: doc.title,
    canonical: doc.querySelector('[rel="canonical"]').href,
    description: doc.querySelector('[name="description"]').content,
  };
}

let page = readPage(document);
const pages = new Map([[location.pathname, Promise.resolve(page)]]);
let listeners;
let scrollProgress = 0;
let depth = page.className === 'page' && !motion.matches ? productDepth : 0;
let glow = depth ? 0.22 : 0;
const updateCamera = mountObsidian(document.querySelector('.obsidian'), depth);
let frame = 0;
let lastFrame = 0;
let passage;
let request = 0;

function loadPage(path) {
  if (!pages.has(path)) {
    const pending = fetch(path).then(async (response) => {
      if (!response.ok) throw new Error('Cavern page unavailable');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (!doc.querySelector('main') || !doc.querySelector('.obsidian')) throw new Error('Invalid cavern page');
      return readPage(doc);
    }).catch((error) => {
      pages.delete(path);
      throw error;
    });
    pages.set(path, pending);
  }
  return pages.get(path);
}

function mountShowcaseClips(product, signal) {
  for (const button of product.querySelectorAll('.clip-toggle')) {
    const clip = document.getElementById(button.getAttribute('aria-controls'));
    let isIntersecting = false;
    let hasScrolled = false;
    let manualPlay = false;
    let userPaused = false;

    const updateButton = () => {
      button.disabled = !isIntersecting;
      button.textContent = clip.paused ? 'Play' : 'Pause';
    };
    const updatePlayback = () => {
      const shouldPlay = isIntersecting && (manualPlay || (hasScrolled && !motion.matches && !userPaused));
      if (shouldPlay) clip.play().catch(() => {});
      else clip.pause();
    };

    window.addEventListener('scroll', () => {
      hasScrolled = true;
      updatePlayback();
    }, { once: true, passive: true, signal });

    // A user can start playback even when reduced motion blocks autoplay.
    button.addEventListener('click', () => {
      if (!isIntersecting) return;
      userPaused = !clip.paused;
      manualPlay = !userPaused;
      updatePlayback();
    }, { signal });
    clip.addEventListener('play', updateButton, { signal });
    clip.addEventListener('pause', updateButton, { signal });
    motion.addEventListener('change', updatePlayback, { signal });

    const observer = new IntersectionObserver((entries) => {
      if (signal.aborted) return;
      isIntersecting = entries.at(-1).isIntersecting;
      updatePlayback();
      updateButton();
    });
    observer.observe(clip);
    signal.addEventListener('abort', () => {
      observer.disconnect();
      clip.pause();
    }, { once: true });

    updateButton();
    clip.controls = false;
    button.hidden = false;
  }
}

function mountPage() {
  listeners = new AbortController();
  const { signal } = listeners;
  mountSculpt(signal);
  const product = document.querySelector('.product');
  scrollProgress = 0;
  if (product) {
    mountShowcaseClips(product, signal);
    const hero = product.querySelector('.product-hero');
    const showcase = product.querySelector('.showcase');
    const featureGrid = product.querySelector('.feature-grid');
    const cards = Array.from(product.querySelectorAll('.feature'));
    function trackScroll() {
      if (motion.matches) {
        scrollProgress = 0;
        schedule();
        return;
      }
      const height = innerHeight;
      const extent = Math.max(1, document.documentElement.scrollHeight - height);
      scrollProgress = clamp(scrollY / extent);
      // Measure the layout boxes. Only their children move.
      const heroExit = clamp(scrollY / Math.min(hero.offsetHeight, height * 0.48));
      const stage = clamp(scrollY / Math.max(1, showcase.getBoundingClientRect().top + scrollY - height * 0.12));
      const gridTop = featureGrid.getBoundingClientRect().top;
      const handoff = clamp((height * 0.92 - gridTop) / (height * 0.36));
      product.style.setProperty('--handoff', handoff.toFixed(4));
      const reveals = cards.map((card, i) =>
        clamp((height * 0.98 - gridTop - card.offsetTop) / (height * 0.26) - i * 0.10));
      product.style.setProperty('--hero-exit', heroExit.toFixed(4));
      product.style.setProperty('--stage', stage.toFixed(4));
      cards.forEach((card, i) => card.style.setProperty('--reveal', reveals[i].toFixed(4)));
      schedule();
    }
    window.addEventListener('scroll', trackScroll, { passive: true, signal });
    window.addEventListener('resize', trackScroll, { signal });
    motion.addEventListener('change', trackScroll, { signal });
    document.fonts.ready.then(() => { if (!signal.aborted) trackScroll(); });
    trackScroll();
  } else {
    // The cached terminal keeps its demo state and node-local controls.
    page.navigateProjects ??= mountPortfolio();
    document.addEventListener('keydown', page.navigateProjects, { signal });
  }
  const warm = () => loadPage(product ? '/' : '/t3oxide/').catch(() => {});
  if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 1000 });
  else setTimeout(warm, 0);
  for (const link of document.querySelectorAll('#project-open, [data-cavern-return]')) {
    link.addEventListener('pointerenter', warm, { once: true, signal });
    link.addEventListener('focus', warm, { once: true, signal });
  }
  schedule();
}

function swap(next, url, push) {
  listeners.abort();
  for (const node of page.nodes) node.remove();
  if (push) {
    history.scrollRestoration = 'manual';
    history.pushState(null, '', url);
  }
  page = next;
  document.title = page.title;
  document.querySelector('[rel="canonical"]').href = page.canonical;
  document.querySelector('[name="description"]').content = page.description;
  document.body.className = page.className;
  document.body.append(...page.nodes);
  window.scrollTo({ top: 0, behavior: 'instant' });
  mountPage();
  const main = document.querySelector('main');
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
}

async function navigate(url, push) {
  const id = ++request;
  passage = null;
  delete document.body.dataset.passage;
  try {
    const next = await loadPage(url.pathname);
    if (id !== request || next === page) return;
    if (motion.matches) {
      swap(next, url, push);
      return;
    }
    passage = { next, url, push, start: performance.now(), depth, glow };
    document.body.dataset.passage = 'leaving';
    schedule();
  } catch {
    if (id !== request) return;
    if (push) location.assign(url.href);
    else location.reload();
  }
}

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('#project-open, [data-cavern-return]');
  if (!link || link.origin !== location.origin || event.defaultPrevented ||
      event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  if (!passage || passage.next === page) navigate(new URL(link.href), true);
});
window.addEventListener('popstate', () => navigate(new URL(location.href), false));

function schedule() {
  if (!frame) frame = requestAnimationFrame(advance);
}

function advance(time) {
  frame = 0;
  let moving = false;
  if (passage) {
    const t = motion.matches ? 1 : clamp((time - passage.start) / duration);
    const eased = t * t * (3 - 2 * t);
    const inside = passage.next.className === 'page' && !motion.matches;
    const target = inside ? productDepth : 0;
    depth = passage.depth + (target - passage.depth) * eased;
    glow = passage.glow * (1 - eased) + (inside ? 0.22 : 0) * eased + 0.92 * Math.sin(Math.PI * t) ** 2;
    if (t >= swapAt && passage.next !== page) {
      swap(passage.next, passage.url, passage.push);
      document.body.dataset.passage = 'arriving';
    }
    if (t === 1) passage = null;
    moving = true;
  } else {
    const inside = page.className === 'page' && !motion.matches;
    const targetDepth = inside ? productDepth + scrollProgress * 0.18 : 0;
    const targetGlow = inside ? 0.22 + scrollProgress * 0.34 : 0;
    const blend = motion.matches ? 1 : 1 - Math.exp(-Math.min(time - lastFrame, 64) / 115);
    depth += (targetDepth - depth) * blend;
    glow += (targetGlow - glow) * blend;
    moving = Math.abs(targetDepth - depth) + Math.abs(targetGlow - glow) > 0.001;
    if (!moving) {
      depth = targetDepth;
      glow = targetGlow;
      delete document.body.dataset.passage;
    }
  }
  lastFrame = time;
  updateCamera?.(depth, glow);
  if (moving) schedule();
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    ++request;
    passage = null;
    delete document.body.dataset.passage;
    schedule();
  }
});
mountPage();
