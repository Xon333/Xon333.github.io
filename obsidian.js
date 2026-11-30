const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec3 uPointer;
out vec4 pixel;

// The outer vertices sit beyond the viewport so the slab still covers it as the view shifts.
const vec3 vertices[16] = vec3[16](
  vec3(-0.15, -0.15,  0.01), vec3(0.18, -0.15,  0.08), vec3(0.64, -0.15, -0.12), vec3(1.15, -0.15,  0.02),
  vec3(-0.15,  0.14, -0.12), vec3(0.28,  0.32,  0.13), vec3(0.69,  0.17, -0.06), vec3(1.15,  0.37,  0.11),
  vec3(-0.15,  0.59,  0.07), vec3(0.20,  0.75, -0.06), vec3(0.75,  0.66,  0.15), vec3(1.15,  0.80, -0.12),
  vec3(-0.15,  1.15, -0.11), vec3(0.34,  1.15,  0.06), vec3(0.61,  1.15, -0.07), vec3(1.15,  1.15,  0.09)
);

const ivec3 facets[18] = ivec3[18](
  ivec3(0, 1, 5), ivec3(0, 5, 4), ivec3(1, 2, 5), ivec3(2, 6, 5), ivec3(2, 3, 7), ivec3(2, 7, 6),
  ivec3(4, 5, 8), ivec3(5, 9, 8), ivec3(5, 6, 10), ivec3(5, 10, 9), ivec3(6, 7, 10), ivec3(7, 11, 10),
  ivec3(8, 9, 12), ivec3(9, 13, 12), ivec3(9, 10, 14), ivec3(9, 14, 13), ivec3(10, 11, 15), ivec3(10, 15, 14)
);

float cross2(vec2 a, vec2 b) {
  return a.x * b.y - a.y * b.x;
}

float hash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 t = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(cell), hash(cell + vec2(1, 0)), t.x),
    mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), t.x),
    t.y
  );
}

// Project the shared 3D vertices along the view rays, then recover the point on the hit face.
void traceSlab(vec2 uv, vec2 parallax, out vec3 a, out vec3 b, out vec3 c, out vec3 weights) {
  weights = vec3(1, 0, 0);
  for (int i = 0; i < facets.length(); i++) {
    ivec3 face = facets[i];
    a = vertices[face.x];
    b = vertices[face.y];
    c = vertices[face.z];
    vec2 pa = a.xy + parallax * a.z - uv;
    vec2 pb = b.xy + parallax * b.z - uv;
    vec2 pc = c.xy + parallax * c.z - uv;
    weights = vec3(cross2(pb, pc), cross2(pc, pa), cross2(pa, pb));
    if (all(greaterThanEqual(weights, vec3(-1e-7)))) break;
  }
  weights /= weights.x + weights.y + weights.z;
}

// GGX specular with Smith masking and Schlick Fresnel for dielectric glass (F0 ≈ 4%).
float reflectGlass(vec3 normal, vec3 view, vec3 light, float roughness) {
  vec3 halfway = normalize(light + view);
  float noL = max(dot(normal, light), 0.0);
  float noV = max(dot(normal, view), 0.001);
  float noH = clamp(dot(normal, halfway), 0.0, 1.0);
  float voH = clamp(dot(view, halfway), 0.0, 1.0);
  float alpha = roughness * roughness;
  float alphaSquared = alpha * alpha;
  float spread = noH * noH * (alphaSquared - 1.0) + 1.0;
  float distribution = alphaSquared / (3.141593 * spread * spread);
  float visibility = 0.5 / max(
    noL * sqrt(noV * noV * (1.0 - alphaSquared) + alphaSquared) +
    noV * sqrt(noL * noL * (1.0 - alphaSquared) + alphaSquared), 0.001
  );
  float fresnel = 0.04 + 0.96 * pow(1.0 - voH, 5.0);
  return distribution * visibility * fresnel * noL;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 extent = vec2(clamp(uResolution.x / uResolution.y, 0.70, 2.0), 1.0);
  vec2 viewShift = (uPointer.xy - 0.5) * (0.10 * uPointer.z);
  vec3 a, b, c, weights;
  traceSlab(uv, viewShift / extent, a, b, c, weights);
  a.xy *= extent;
  b.xy *= extent;
  c.xy *= extent;
  vec3 surface = a * weights.x + b * weights.y + c * weights.z;
  vec3 faceCross = cross(b - a, c - a);
  float area = length(faceCross);
  vec3 faceNormal = faceCross / area;

  // Each barycentric coordinate measures distance from the opposite edge.
  vec3 edgeA = c - b;
  vec3 edgeB = a - c;
  vec3 edgeC = b - a;
  vec3 edgeDistances = weights * area / vec3(length(edgeA), length(edgeB), length(edgeC));
  float edge = min(edgeDistances.x, min(edgeDistances.y, edgeDistances.z));
  vec3 edgeTangent = edge == edgeDistances.x ? edgeA : (edge == edgeDistances.y ? edgeB : edgeC);
  float bevel = 1.0 - smoothstep(0.0, 0.008, edge);
  vec3 outward = cross(normalize(edgeTangent), faceNormal);

  // Shallow shell-like ripples and fine grain perturb the glass within each plane.
  vec2 center = (a.xy + b.xy + c.xy) / 3.0;
  float variation = hash(center * 19.0);
  vec2 shell = (surface.xy - center + vec2(0.11, -0.15)) * vec2(0.82, 1.1);
  float ripple = sin(length(shell) * 157.0 + 1.5 * noise(surface.xy * 17.0));
  float grain = noise(surface.xy * 235.0);
  float microDepth = 0.000075 * ripple + 0.00007 * (grain - 0.5);
  vec2 microSlope = vec2(dFdx(microDepth), dFdy(microDepth)) * uResolution / extent;
  vec3 normal = normalize(faceNormal + 0.52 * bevel * outward - vec3(microSlope, 0.0) * (1.0 - bevel));
  float roughness = mix(0.40 + 0.07 * variation + 0.05 * grain, 0.28, bevel);

  vec3 view = normalize(vec3(-viewShift, 1.0));
  vec3 keyPosition = vec3(-0.77, 1.62, 0.72);
  vec3 key = normalize(keyPosition - surface);
  float sky = sqrt(max(dot(faceNormal, key), 0.0));
  float exposure = mix(0.75, 1.0, smoothstep(0.05, 0.9, uv.y + 0.30 * (1.0 - uv.x)));
  vec3 glass = mix(vec3(0.0012, 0.0015, 0.0018), vec3(0.0040, 0.0044, 0.0056), variation);
  vec3 color = glass * (0.65 + 0.65 * sky + 0.025 * ripple) * exposure;
  color *= mix(0.69, 1.0, smoothstep(0.0, 0.003, edge));

  vec3 keyReflection = vec3(0.86, 0.95, 1.0) * 0.22 * reflectGlass(normal, view, key, roughness);
  vec2 reach = uPointer.xy * extent - surface.xy;
  vec3 pointerLight = normalize(vec3(reach + vec2(-0.20, 0.10), 0.28 - 0.30 * surface.z));
  float falloff = exp(-7.0 * dot(reach, reach)) * uPointer.z;
  vec3 pointerReflection = vec3(0.74, 0.94, 1.0) * 0.16 * falloff * reflectGlass(normal, view, pointerLight, roughness);
  vec3 reflection = keyReflection * exposure + pointerReflection;
  color += reflection / (1.0 + reflection * mix(350.0, 72.0, bevel));

  // Encode linear light as sRGB and dither the darkest tones before quantization.
  vec3 srgb = mix(12.92 * color, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), color));
  pixel = vec4(srgb + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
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

function mountObsidian(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = [0.5, 0.5, 0];
  const target = [...pointer];
  let resolution;
  let pointerUniform;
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
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.toggleAttribute('data-rendered', true);
    if (moving) schedule();
  }

  function initialize() {
    const program = createProgram(gl);
    if (!program) return;
    gl.useProgram(program);
    resolution = gl.getUniformLocation(program, 'uResolution');
    pointerUniform = gl.getUniformLocation(program, 'uPointer');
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
  initialize();
}

mountObsidian(document.querySelector('.obsidian'));
