const vertexSource = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec3 uPointer;
uniform sampler2D uObsidian;
out vec4 pixel;

float luminance(vec2 uv) {
  return dot(texture(uObsidian, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 texels = vec2(textureSize(uObsidian, 0));
  vec2 viewport = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x * texels.y / (uResolution.y * texels.x);
  vec2 cover = min(vec2(aspect, 1.0 / aspect), 1.0);
  vec2 uv = 0.5 + (viewport - 0.5) * cover * 0.99;

  float depth = luminance(uv);
  vec2 viewShift = (uPointer.xy - 0.5) * uPointer.z;
  uv += viewShift * cover * (0.003 + 0.018 * depth);

  // The luminance gradient gives the local slope of the photographed ridges.
  vec2 texel = 1.0 / texels;
  vec2 dx = vec2(texel.x, 0.0);
  vec2 dy = vec2(0.0, texel.y);
  vec2 slope = vec2(
    luminance(uv + dx) - luminance(uv - dx),
    luminance(uv + dy) - luminance(uv - dy)
  );
  vec3 normal = normalize(vec3(-16.0 * slope, 1.0));

  float stone = luminance(uv);
  // Split sheared cells along their cleavage planes. The photo keeps each face
  // irregular without drawing a repeated triangle outline across the stone.
  vec2 bed = (uv - 0.5) * vec2(16.0, 9.0);
  bed = mat2(1.0, 0.34, -0.62, 1.0) * bed;
  bed += 0.37 * sin(bed.yx * vec2(0.94, 0.67));
  vec2 face = floor(bed);
  vec2 local = fract(bed);
  float upper = step(1.0, local.x + local.y);
  float grain = fract(sin(dot(mod(face, 53.0), vec2(23.17, 81.43)) + upper * 4.7) * 15731.74);
  float cleavage = min(min(local.x, local.y), abs(1.0 - local.x - local.y));
  float rim = 1.0 - smoothstep(0.003, 0.027, cleavage);
  float body = smoothstep(0.025, 0.58, stone);
  vec3 basalt = mix(vec3(0.012, 0.017, 0.027), vec3(0.118, 0.147, 0.178),
                    body * (0.50 + grain * 0.50));
  basalt += grain * vec3(0.021, 0.026, 0.030);

  // Mineral colour appears along broken faces in two oblique bands.
  float seam = sin(bed.x * 0.78 - bed.y * 1.13 + sin(bed.y));
  vec3 mineral = mix(vec3(0.16, 0.47, 0.19), vec3(0.08, 0.42, 0.58), step(0.0, seam));
  float deposit = smoothstep(0.57, 0.95, abs(seam)) * smoothstep(0.26, 0.79, grain);
  vec2 reach = (uPointer.xy - viewport) * vec2(uResolution.x / uResolution.y, 1.0);
  vec3 light = normalize(vec3(reach + vec2(-0.25, 0.18), 0.18));
  float grazing = max(dot(normal, light) - light.z, 0.0);
  float glint = (0.27 + 0.29 * grazing * uPointer.z) * body + 0.098 * rim;
  vec3 rock = basalt + mineral * deposit * glint;
  float edge = length((viewport - vec2(0.51, 0.51)) * vec2(1.33, 1.45));
  float exposure = mix(1.05, 0.16, smoothstep(0.30, 0.99, edge));
  // Tiny inclusions catch light where a mineral seam crosses a shaded ridge.
  float fleck = smoothstep(0.58, 0.87, grazing) * (1.0 - body) * deposit;
  pixel = vec4(rock * exposure + mineral * fleck * rim * 0.27, 1.0);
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

  const image = new Image();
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
    if (!image.naturalWidth || gl.isContextLost()) return;

    const program = createProgram(gl);
    if (!program) return;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'uObsidian'), 0);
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
  image.addEventListener('load', initialize, { once: true });
  image.src = new URL('./assets/obsidian-bg.webp', import.meta.url);
}

mountObsidian(document.querySelector('.obsidian'));
