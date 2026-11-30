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

vec2 hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 t = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(cell).x, hash(cell + vec2(1, 0)).x, t.x),
    mix(hash(cell + vec2(0, 1)).x, hash(cell + vec2(1, 1)).x, t.x),
    t.y
  );
}

// Keep the two nearest seeds to estimate distance to the fractured cell wall.
float fracture(vec2 p, out vec2 local, out vec2 variation) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float first = 8.0;
  float second = 8.0;
  local = vec2(0);
  vec2 neighbor = vec2(0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(x, y);
      vec2 seed = hash(cell + offset);
      vec2 r = offset + 0.15 + 0.70 * seed - f;
      float distanceSquared = dot(r, r);
      if (distanceSquared < first) {
        second = first;
        neighbor = local;
        first = distanceSquared;
        local = r;
        variation = seed;
      } else if (distanceSquared < second) {
        second = distanceSquared;
        neighbor = r;
      }
    }
  }
  return (second - first) / max(2.0 * length(neighbor - local), 0.001);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float scale = min(uResolution.y, uResolution.x * 1.7);
  vec2 screen = (uv - 0.5) * uResolution / scale;
  // Foreshorten distant chips on the slab and displace the relief a few pixels.
  vec2 plane = screen * vec2(1.0, 1.25) * (6.6 / (1.0 + 0.43 * screen.y));
  vec2 pointerOffset = (uPointer.xy - 0.5) * uPointer.z;
  vec2 p = plane + pointerOffset * (0.025 + 0.055 * noise(plane * 0.55));
  p = mat2(0.94, 0.34, -0.34, 0.94) * p;

  float knots = noise(p * 2.2);
  float chips = noise(p * 12.0);
  float grain = noise(p * 54.0);
  float stress = noise(p * 0.85 + 9.0);
  vec2 warped = p + 0.32 * vec2(knots - 0.5, noise(p * 2.2 + 23.0) - 0.5);
  warped += 0.10 * vec2(chips - 0.5, noise(p * 9.0 + 11.0) - 0.5);

  vec2 local;
  vec2 variation;
  float edge = fracture(warped, local, variation);
  float seamWidth = mix(0.012, 0.057, knots);
  float seamDepth = mix(0.28, 1.0, smoothstep(0.18, 0.67, stress));
  float ledge = smoothstep(0.006, seamWidth, edge);
  float plate = smoothstep(0.01, 0.13, edge);
  float rim = ledge * (1.0 - smoothstep(seamWidth, 0.14, edge));

  // Offset, unequal-radius arcs give each chip a different conchoidal break.
  float arc = length(local * vec2(0.76, 1.17) + variation - 0.5);
  float rings = arc * mix(23.0, 42.0, variation.x) + 1.25 * knots;
  float scallops = pow(0.5 + 0.5 * sin(rings), 3.0);
  float chipMask = smoothstep(0.23, 0.76, knots + 0.25 * chips) * plate;
  float split = dot(local, vec2(mix(-0.9, 0.9, variation.x), 0.7)) + 0.07 * chips;
  float flake = smoothstep(-0.018, 0.018, split) * smoothstep(0.38, 0.76, variation.y);
  float height = 0.058 * ledge * seamDepth + plate * (0.029 + 0.035 * variation.y);
  height += plate * dot(local, (variation - 0.5) * 0.19);
  height += plate * flake * 0.048 + 0.023 * scallops * chipMask + 0.040 * knots;
  height += 0.014 * chips + 0.0040 * grain;

  // Screen derivatives of the height field give the grazing light its normal.
  float slopeX = dFdx(height) / dFdx(plane.x);
  float slopeY = (dFdy(height) - slopeX * dFdy(plane.x)) / dFdy(plane.y);
  vec3 normal = normalize(vec3(-slopeX, -slopeY, 1.0));
  vec3 light = normalize(vec3(-0.88, 0.60, 0.22));
  vec3 view = normalize(vec3(-0.16 * screen.x, -0.17 - 0.25 * screen.y, 1.0));
  float facing = max(dot(normal, light), 0.0);
  float roughness = clamp(0.65 + 0.25 * chips - 0.30 * rim, 0.35, 0.9);
  float gloss = mix(48.0, 10.0, roughness);
  float reflection = pow(max(dot(normal, normalize(light + view)), 0.0), gloss);

  float exposure = mix(0.48, 1.05, smoothstep(0.0, 1.48, uv.y + 0.64 * (1.0 - uv.x)));
  float occlusion = 1.0 - 0.63 * seamDepth * (1.0 - ledge);
  vec3 glass = mix(vec3(4, 5, 6), vec3(11, 12, 14), 0.26 * variation.x + 0.40 * knots + 0.34 * chips);
  vec3 color = glass * (0.53 + exposure * (0.35 + 1.30 * facing)) * occlusion;
  color += vec3(26, 29, 31) * reflection * facing * exposure * (0.25 + 0.75 * rim);
  color += vec3(8, 9, 10) * scallops * chipMask * facing;

  vec2 toPointer = (uPointer.xy - uv) * uResolution / scale;
  float falloff = exp(-12.0 * dot(toPointer, toPointer));
  vec3 pointerLight = normalize(vec3(toPointer + vec2(-0.19, 0.12), 0.21));
  float glint = pow(max(dot(normal, normalize(pointerLight + view)), 0.0), 22.0);
  color += vec3(8, 16, 19) * glint * rim * falloff * uPointer.z;
  color += vec3((grain - 0.5) * 1.8);
  pixel = vec4(color / 255.0, 1.0);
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
