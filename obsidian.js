const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec3 uPointer;
uniform float uInset;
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

void main() {
  vec2 viewport = gl_FragCoord.xy / uResolution;
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
  vec2 ray = (viewport - vec2(0.48, 0.54)) * aspect * 1.65;
  vec2 look = (uPointer.xy - 0.5) * uPointer.z;

  // Keep the banks in ray space. Only the camera's position along them changes.
  vec2 across = vec2(0.88, 0.475);
  vec2 along = vec2(-across.y, across.x);
  float run = dot(ray, along);
  float acrossRay = dot(ray, across);
  float recess = 1.0 - smoothstep(0.20, 1.05, abs(acrossRay));
  float bend = 0.16 * sin(2.4 * run + 0.4) + 0.05 * sin(4.3 * run - 0.85);
  float crossRay = acrossRay - 0.375 * recess * bend;
  float bank = crossRay < 0.0 ? -1.0 : 1.0;
  float aperture = 1.0 + 0.375 * recess * (0.25 * sin(2.8 * run + bank * 1.9)
                                         + 0.10 * sin(4.2 * run - bank * 0.7));
  float offset = bank * dot(look, across) * 0.065;
  float distanceToWall = (aperture - offset) / max(abs(crossRay), 0.036);
  vec2 direction = vec2(run, 1.0);
  vec2 origin = vec2(dot(look, along) * 0.07 + bank * 7.24, 0.0);

  // Establish the depth of the plates before sliding along their bedding.
  mat2 bedding = mat2(2.64, 0.72, -1.02, 2.08);
  vec2 bed = bedding * (origin + direction * distanceToWall);
  float relief = fracture(bed * 0.68).x;
  origin.y += uInset + uTravel;
  bed = bedding * (origin + direction * distanceToWall * (0.88 + relief * 0.22));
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
  vec3 rock = mix(vec3(0.044, 0.041, 0.039), vec3(0.203, 0.192, 0.177),
                  0.60 * grazing + 0.24 * plates.x + 0.16 * grain);
  rock *= 0.56 + 2.7 * grain;
  rock += vec3(0.18, 0.176, 0.166) * glint * (0.45 + grain);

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
  vec3 ore = mix(vec3(0.048, 0.48, 0.24), vec3(0.35, 0.72, 0.49), smoothstep(0.3, 0.8, chips.x));
  float lode = smoothstep(0.20, 0.60, plates.x + 0.12 * chips.x);
  rock += (1.0 + uGlow) * ore * lode * (vein * (0.13 + 0.71 * flash) + 0.65 * lip + 0.20 * hairline);
  rock += vec3(0.76, 0.83, 0.70) * vein * lode * pow(flash, 4.0);

  float haze = exp(-0.17 * distanceToWall);
  vec3 air = mix(vec3(0.022, 0.021, 0.020), vec3(0.073, 0.070, 0.064),
                 smoothstep(-0.45, 0.58, dot(ray, along)));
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

function mountObsidian(canvas, inset) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;

  const image = new Image();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = [0.5, 0.5, 0];
  const target = [...pointer];
  let resolution;
  let pointerUniform;
  let travelUniform;
  let glowUniform;
  let travel = 0;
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

    if (document.body.dataset.passage === 'leaving') {
      target[0] = target[1] = 0.5;
      target[2] = 0;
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
    gl.uniform1f(gl.getUniformLocation(program, 'uInset'), inset);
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
    if (motion.matches || document.body.dataset.passage || event.pointerType !== 'mouse') return;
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

const product = document.querySelector('.product');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const productDepth = 0.44;
const inset = product ? productDepth : 0;
const updateCamera = mountObsidian(document.querySelector('.obsidian'), inset);
const passageKey = 'obsidian-arrival';
const duration = 420;
let depth = inset;
let glow = 0;
let destination;
let frame = 0;
let passageStart = 0;
let startDepth = inset;
let startGlow = 0;
let lastFrame = 0;

function consumeArrival() {
  try {
    const marker = JSON.parse(sessionStorage.getItem(passageKey));
    sessionStorage.removeItem(passageKey);
    return marker?.path === location.pathname && Date.now() < marker.expires;
  } catch {
    return false;
  }
}

function navigate() {
  try {
    sessionStorage.setItem(passageKey, JSON.stringify({
      path: destination.pathname, expires: Date.now() + 5000,
    }));
  } catch { /* The link also works with storage disabled. */ }
  location.assign(destination.href);
}

export function bindCavernLink(link) {
  link.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || motion.matches || link.origin !== location.origin) return;
    event.preventDefault();
    if (destination) return;
    destination = new URL(link.href);
    startDepth = depth;
    startGlow = glow;
    passageStart = performance.now();
    document.body.dataset.passage = 'leaving';
    schedule();
  });
}

const hero = product?.querySelector('.product-hero');
const showcase = product?.querySelector('.showcase');
const featureGrid = product?.querySelector('.feature-grid');
const cards = Array.from(document.querySelectorAll('.feature'));
const clamp = (n) => Math.min(1, Math.max(0, n));
let scrollProgress = 0;

function trackScroll() {
  if (product && !motion.matches) {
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
  } else {
    scrollProgress = 0;
  }
  schedule();
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(advance);
}

function advance(time) {
  frame = 0;
  let moving = false;
  if (destination) {
    const t = motion.matches ? 1 : clamp((time - passageStart) / duration);
    const eased = t * t * (3 - 2 * t);
    depth = startDepth + ((product ? 0 : productDepth) - startDepth) * eased;
    glow = startGlow + (0.26 - startGlow) * eased;
    if (t === 1) {
      updateCamera?.(depth - inset, glow);
      navigate();
      return;
    }
    moving = true;
  } else {
    const targetDepth = inset + scrollProgress * 0.14;
    const targetGlow = product ? 0.06 + scrollProgress * 0.085 : 0;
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
  updateCamera?.(depth - inset, glow);
  if (moving) schedule();
}

if (consumeArrival() && !motion.matches) {
  document.body.dataset.passage = 'arriving';
  glow = 0.26;
}
document.querySelectorAll('[data-cavern-return]').forEach(bindCavernLink);
if (product) {
  window.addEventListener('scroll', trackScroll, { passive: true });
  window.addEventListener('resize', trackScroll);
  document.fonts.ready.then(trackScroll);
}
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    destination = null;
    depth = inset;
    glow = 0;
    delete document.body.dataset.passage;
  }
  trackScroll();
});
motion.addEventListener('change', trackScroll);
trackScroll();
