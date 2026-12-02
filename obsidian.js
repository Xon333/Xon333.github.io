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

// A sloping fault cuts both banks. Its wider entrance opens around the terminal.
float fault(float z) {
  return 0.95 * sin(z * 0.18) + 0.48 * sin(z * 0.37 + 0.8);
}

float fold(float x) {
  return abs(fract(x) * 2.0 - 1.0);
}

// Positive in the passage. The banks have different bedding and broken shelves.
// Each shelf has an inclined top, a steep lip, and a recessed underside.
float clearance(vec3 p) {
  float crosscut = p.x - fault(p.z) - 0.14 * p.y;
  float bank = sign(crosscut);
  vec2 bed = p.yz + bank * vec2(3.1, 7.4);
  float joint = fold(dot(bed, vec2(0.11, 0.16)));
  float course = fold(dot(bed, vec2(0.19, -0.035)) + 0.14 * joint);
  float shelf = clamp((course - 0.38) * 2.9, 0.0, 0.88);
  float splinter = abs(fold(dot(bed, vec2(0.26, 0.12))) - 0.6 * joint);
  float mouth = 2.15 * (1.0 - smoothstep(-1.5, 6.5, p.z));
  float width = 3.05 + mouth + 1.45 * joint - shelf + 0.56 * splinter;
  return width - abs(crosscut);
}

vec3 faceNormal(vec3 p) {
  const float e = 0.003;
  float d = clearance(p);
  return normalize(vec3(clearance(p + vec3(e, 0, 0)) - d,
                        clearance(p + vec3(0, e, 0)) - d,
                        clearance(p + vec3(0, 0, e)) - d));
}

float stoneGrain(vec3 p, vec3 n, float lod) {
  vec3 weight = pow(abs(n), vec3(4.0));
  weight /= dot(weight, vec3(1));
  p *= 0.24;
  return dot(weight, vec3(textureLod(uObsidian, p.yz, lod).g,
                          textureLod(uObsidian, p.zx, lod).g,
                          textureLod(uObsidian, p.xy, lod).g));
}

vec3 stone(vec3 p, vec3 ray, float footprint) {
  vec3 n = faceNormal(p);
  float surfaceFootprint = footprint / max(0.12, abs(dot(n, ray)));
  float grain = stoneGrain(p, n, log2(max(1.0, surfaceFootprint * 0.24 * float(textureSize(uObsidian, 0).x))));
  vec2 bed = vec2(dot(p, vec3(0.34, 0.91, -0.29)), dot(p, vec3(-0.49, 0.21, 0.86)));
  vec3 plates = fracture(bed * 0.93);
  vec3 chips = fracture(bed * 3.1 + plates.x * 0.45);
  vec3 cut = vec3(0.34, 0.91, -0.29) * plates.y + vec3(-0.49, 0.21, 0.86) * plates.z;
  n = normalize(n + 0.37 * (cut - n * dot(cut, n)));

  vec3 light = normalize(vec3(-0.44, 0.79, -0.50));
  float key = max(dot(n, light), 0.0);
  float fill = max(dot(n, normalize(vec3(0.74, 0.26, -0.61))), 0.0);
  float glint = pow(max(dot(n, normalize(light - ray)), 0.0), 15.0);
  float tone = (0.060 + 0.23 * key + 0.105 * fill) * (0.65 + 1.35 * grain + 0.26 * plates.x);
  vec3 rock = vec3(0.97, 0.985, 1.0) * tone + vec3(0.26, 0.27, 0.28) * glint;

  // A cut through a mineral layer exposes a jagged ribbon and a pale crystal lip.
  float strata = dot(p, vec3(-0.22, 0.33, 0.16)) + plates.x * 0.58 + chips.x * 0.13;
  float seam = fract(strata) - 0.5;
  float aa = clamp(surfaceFootprint * 0.8, 0.001, 0.065);
  float width = 0.014 + 0.067 * plates.x * plates.x;
  float vein = 1.0 - smoothstep(width - aa, width + aa, abs(seam));
  float lip = 1.0 - smoothstep(0.001, 0.006 + aa, abs(seam + width * 0.58));
  vec3 crystal = fracture(bed * vec2(6.4, 12.0));
  float flash = pow(clamp(0.5 + dot(crystal.yz, vec2(-0.44, 0.79)), 0.0, 1.0), 3.0);
  float lode = smoothstep(0.20, 0.64, plates.x + chips.x * 0.15);
  vec3 jade = mix(vec3(0.070, 0.37, 0.23), vec3(0.32, 0.64, 0.47), chips.x);
  return rock + lode * vein * ((0.51 + 1.52 * uGlow) * jade
                            + (0.28 * lip + 0.42 * flash) * vec3(0.63, 0.80, 0.69));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uResolution * vec2(0.48, 0.54)) / uResolution.y;
  const vec2 across = vec2(0.88, 0.475);
  vec3 ray = normalize(vec3(dot(uv, across), dot(uv, vec2(-across.y, across.x)), 0.72));
  float z = -3.2 + 9.0 * uTravel;
  vec3 camPos = vec3(fault(z), 0.16 + 0.035 * z, z);
  vec3 air = mix(vec3(0.006, 0.009, 0.008), vec3(0.015, 0.022, 0.019),
                 smoothstep(-0.55, 0.8, ray.y));
  const float farClip = 34.0;
  // Bound how quickly either bank can approach this ray along its three axes.
  float approach = dot(abs(ray), vec3(1.0, 2.15, 2.05));
  float t = 0.0;
  vec3 color = air;
  for (int i = 0; i < 40; ++i) {
    vec3 p = camPos + t * ray;
    float gap = clearance(p);
    float footprint = max(0.0015, t / (0.72 * uResolution.y));
    if (gap < 0.008 + 0.55 * footprint) {
      float visibility = exp(-0.057 * t) * (1.0 - smoothstep(23.0, farClip, t));
      color = mix(air, stone(p, ray, footprint), visibility);
      break;
    }
    t += gap / approach;
    if (t > farClip) break;
  }
  pixel = vec4(color, 1.0);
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
  let resolution;
  let travelUniform;
  let glowUniform;
  let travel = initialDepth;
  let glow = 0;
  let frame = 0;
  let canDraw = false;
  let lastDraw = -Infinity;
  const stillPixels = 560000;
  let movingPixels = stillPixels;
  let moving = false;

  function schedule() {
    if (canDraw && !frame) frame = requestAnimationFrame(draw);
  }

  function draw(time, force = false) {
    frame = 0;
    const elapsed = time - lastDraw;
    if (!force && elapsed < 1000 / 30 - 0.6) {
      schedule();
      return;
    }
    lastDraw = time;

    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const budget = moving ? movingPixels : stillPixels;
    const scale = Math.min(devicePixelRatio, 1.25, Math.sqrt(budget / (width * height)));
    const pixelsWide = Math.max(1, Math.floor(width * scale));
    const pixelsHigh = Math.max(1, Math.floor(height * scale));
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(travelUniform, travel);
    gl.uniform1f(glowUniform, glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.toggleAttribute('data-rendered', true);

    // Measure the next frame boundary without waiting on the GPU. Use a smaller
    // buffer during travel on slow devices, then resolve the stone at rest.
    requestAnimationFrame((next) => {
      const ms = next - time;
      if (ms > 42 && !document.hidden) {
        movingPixels = Math.min(movingPixels, Math.max(8192, pixelsWide * pixelsHigh * 24 / ms));
      } else if (!moving && ms < 28) {
        movingPixels = stillPixels;
      }
    });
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
    travelUniform = gl.getUniformLocation(program, 'uTravel');
    glowUniform = gl.getUniformLocation(program, 'uGlow');
    canDraw = true;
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
  image.addEventListener('load', initialize, { once: true });
  image.src = new URL('./assets/obsidian-bg.webp', import.meta.url);
  return (depth, lift, inMotion, time) => {
    if (travel === depth && glow === lift && moving === inMotion) return;
    moving = inMotion;
    travel = depth;
    glow = lift;
    if (!canDraw) return;
    cancelAnimationFrame(frame);
    draw(time, lift === 1 || !moving);
  };
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const productDepth = 1;
const duration = 420;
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
let depth = page.className === 'page' ? productDepth : 0;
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

function mountPage() {
  listeners = new AbortController();
  const { signal } = listeners;
  mountSculpt(signal);
  const product = document.querySelector('.product');
  scrollProgress = 0;
  if (product) {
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
      const heroExit = clamp(scrollY / Math.max(hero.offsetHeight, height * 0.38));
      const stage = clamp(1 - (showcase.getBoundingClientRect().top - height * 0.12) / (height * 0.48));
      const gridTop = featureGrid.getBoundingClientRect().top;
      const reveals = cards.map((card, i) =>
        clamp((height * 0.98 - gridTop - card.offsetTop) / (height * 0.24) - i * 0.12));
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
    if (!push || motion.matches) {
      swap(next, url, push);
      return;
    }
    passage = { next, url, start: performance.now(), depth, glow };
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
  if (!link || link.origin !== location.origin || motion.matches || event.defaultPrevented ||
      event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  if (!passage) navigate(new URL(link.href), true);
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
    const target = passage.next.className === 'page' ? productDepth : 0;
    // Finish the final stretch while the new foreground appears.
    depth = passage.depth + (target - passage.depth) * 0.85 * eased;
    glow = passage.glow + (1.0 - passage.glow) * eased;
    if (t === 1) {
      swap(passage.next, passage.url, true);
      passage = null;
      document.body.dataset.passage = 'arriving';
    }
    moving = true;
  } else {
    const inside = page.className === 'page';
    const targetDepth = inside ? productDepth + scrollProgress * 0.10 : 0;
    const targetGlow = inside ? 0.22 + scrollProgress * 0.43 : 0;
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
  updateCamera?.(depth, glow, moving, time);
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
