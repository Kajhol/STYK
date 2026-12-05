/**
 * Symulacja płynu w tle pasa nagłówka (WebGL2, „stable fluids”: adwekcja, wirowość, ciśnienie Jacobiego).
 * Czysta dekoracja: barwnik w kolorach znaku STYK (zielony Po drodze, niebieski Razem) na kolorze pasa.
 * Bez zależności. Zwraca null, gdy przeglądarka nie ma WebGL2 albo renderowania do tekstur float (wtedy zostaje aura CSS).
 */

type RGB = [number, number, number]
export type FluidColors = { band: RGB; along: RGB; together: RGB }
export type Fluid = {
  /** Ruch wskaźnika w pikselach płótna (CSS), z przesunięciem od poprzedniej pozycji. */
  pointer(x: number, y: number, dx: number, dy: number): void
  /** Układ kół z logo w pikselach CSS płótna: średnica koła i pionowy środek (od góry). */
  setLayout(diameter: number, centerY: number): void
  setRunning(running: boolean): void
  resize(): void
  destroy(): void
}

const VS = `#version 300 es
precision highp float;
in vec2 aPosition;
uniform vec2 texelSize;
out vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0); vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y); vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
out vec4 o;
`

const FS = {
  splat: `${HEAD}
uniform sampler2D uTarget; uniform float aspectRatio; uniform vec3 color; uniform vec2 point; uniform float radius;
void main() {
  vec2 p = vUv - point; p.x *= aspectRatio;
  vec3 s = exp(-dot(p, p) / radius) * color;
  o = vec4(texture(uTarget, vUv).xyz + s, 1.0);
}`,
  advection: `${HEAD}
uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 texelSize; uniform float dt; uniform float dissipation;
void main() {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
  o = texture(uSource, coord) / (1.0 + dissipation * dt);
}`,
  divergence: `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).x; float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y; float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`,
  curl: `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).y; float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x; float B = texture(uVelocity, vB).x;
  o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`,
  vorticity: `${HEAD}
uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;
void main() {
  float L = texture(uCurl, vL).x; float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x; float B = texture(uCurl, vB).x; float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001; force *= curl * C; force.y *= -1.0;
  vec2 v = texture(uVelocity, vUv).xy + force * dt;
  o = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`,
  pressure: `${HEAD}
uniform sampler2D uPressure; uniform sampler2D uDivergence;
void main() {
  float L = texture(uPressure, vL).x; float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x; float B = texture(uPressure, vB).x;
  o = vec4((L + R + B + T - texture(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}`,
  gradient: `${HEAD}
uniform sampler2D uPressure; uniform sampler2D uVelocity;
void main() {
  float L = texture(uPressure, vL).x; float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x; float B = texture(uPressure, vB).x;
  o = vec4(texture(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0);
}`,
  clear: `${HEAD}
uniform sampler2D uTexture; uniform float value;
void main() { o = value * texture(uTexture, vUv); }`,
  // Podstawa = aura z logo: kolor pasa i dwa koła (zielone Po drodze, niebieskie Razem) w trybie „screen”,
  // dokładnie jak wersja CSS. Na wierzchu delikatny barwnik płynu (z miękkim limitem jasności).
  display: `${HEAD}
uniform sampler2D uTexture; uniform vec3 band; uniform vec3 along; uniform vec3 together;
uniform vec2 uRes; uniform vec2 uA; uniform vec2 uB; uniform float uR;
float ring(vec2 p, vec2 c) {
  float r = length(p - c) / uR;
  return r < 0.55 ? mix(1.0, 0.43, r / 0.55) : mix(0.43, 0.0, clamp((r - 0.55) / 0.45, 0.0, 1.0));
}
vec3 screen(vec3 base, vec3 col, float a) { return 1.0 - (1.0 - base) * (1.0 - col * a); }
void main() {
  vec2 p = vUv * uRes;
  vec3 col = band;
  col = screen(col, along, 0.7 * ring(p, uA));
  col = screen(col, together, 0.75 * ring(p, uB));
  vec3 c = texture(uTexture, vUv).rgb;
  vec3 d = c / (1.0 + c);
  o = vec4(col + d * 0.22, 1.0);
}`,
}

type Program = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
type FBO = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; texel: [number, number] }
type Double = { read: FBO; write: FBO; swap(): void }

const CONFIG = {
  // „Za szybą”: barwnik w niskiej rozdzielczości (miękkie, rozmyte plamy zamiast ostrych smug), wolny czas,
  // łagodne wiry i delikatna, szeroka reakcja na mysz.
  simRes: 96,
  dyeRes: 160,
  timeScale: 0.5,
  velocityDissipation: 1.2,
  dyeDissipation: 0.8,
  pressureIterations: 16,
  curl: 4,
  pointerForce: 900,
  pointerRadius: 0.014,
  sourceRadius: 0.02,
}

export function createFluid(canvas: HTMLCanvasElement, colors: FluidColors): Fluid | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false })
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    return s
  }
  const vs = compile(gl.VERTEX_SHADER, VS)
  const make = (fs: string): Program => {
    const program = gl.createProgram()!
    gl.attachShader(program, vs)
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fs))
    gl.bindAttribLocation(program, 0, 'aPosition')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program')
    const u: Program['u'] = {}
    const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(program, i)!.name
      u[name] = gl.getUniformLocation(program, name)
    }
    return { program, u }
  }

  let P: Record<keyof typeof FS, Program>
  try {
    P = Object.fromEntries(Object.entries(FS).map(([k, src]) => [k, make(src)])) as Record<keyof typeof FS, Program>
  } catch {
    return null
  }

  // Pełnoekranowy prostokąt (dwa trójkąty).
  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1]), gl.STATIC_DRAW)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.enableVertexAttribArray(0)

  const fbo = (w: number, h: number): FBO => {
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { tex, fbo: fb, w, h, texel: [1 / w, 1 / h] }
  }
  const double = (w: number, h: number): Double => {
    const d = { read: fbo(w, h), write: fbo(w, h), swap() {
      const t = d.read
      d.read = d.write
      d.write = t
    } }
    return d
  }
  const free = (f: FBO) => {
    gl.deleteTexture(f.tex)
    gl.deleteFramebuffer(f.fbo)
  }

  const res = (base: number) => {
    const aspect = canvas.width / Math.max(1, canvas.height)
    const min = Math.round(base)
    const max = Math.round(base * Math.max(aspect, 1 / aspect))
    return aspect >= 1 ? { w: max, h: min } : { w: min, h: max }
  }

  let velocity: Double, dye: Double, pressure: Double, divergence: FBO, curl: FBO
  const allocate = () => {
    const s = res(CONFIG.simRes)
    const d = res(CONFIG.dyeRes)
    velocity = double(s.w, s.h)
    pressure = double(s.w, s.h)
    divergence = fbo(s.w, s.h)
    curl = fbo(s.w, s.h)
    dye = double(d.w, d.h)
  }
  const release = () => {
    for (const d of [velocity, dye, pressure]) {
      free(d.read)
      free(d.write)
    }
    free(divergence)
    free(curl)
  }

  const sizeCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
    if (canvas.width === w && canvas.height === h) return false
    canvas.width = w
    canvas.height = h
    return true
  }
  sizeCanvas()
  allocate()

  const program = (p: Program) => {
    gl.useProgram(p.program)
    return p.u
  }
  const blit = (target: FBO | null) => {
    if (target) {
      gl.viewport(0, 0, target.w, target.h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
    } else {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }
  const bind = (unit: number, f: FBO) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, f.tex)
    return unit
  }

  const splat = (x: number, y: number, dx: number, dy: number, color: RGB, radius: number) => {
    const aspect = canvas.width / canvas.height
    let u = program(P.splat)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uTarget, bind(0, velocity.read))
    gl.uniform1f(u.aspectRatio, aspect)
    gl.uniform2f(u.point, x, y)
    gl.uniform3f(u.color, dx, dy, 0)
    gl.uniform1f(u.radius, radius * (aspect > 1 ? aspect : 1))
    blit(velocity.write)
    velocity.swap()
    u = program(P.splat)
    gl.uniform1i(u.uTarget, bind(0, dye.read))
    gl.uniform3f(u.color, ...color)
    blit(dye.write)
    dye.swap()
  }

  const step = (dt: number) => {
    let u = program(P.curl)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uVelocity, bind(0, velocity.read))
    blit(curl)

    u = program(P.vorticity)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uVelocity, bind(0, velocity.read))
    gl.uniform1i(u.uCurl, bind(1, curl))
    gl.uniform1f(u.curl, CONFIG.curl)
    gl.uniform1f(u.dt, dt)
    blit(velocity.write)
    velocity.swap()

    u = program(P.divergence)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uVelocity, bind(0, velocity.read))
    blit(divergence)

    u = program(P.clear)
    gl.uniform1i(u.uTexture, bind(0, pressure.read))
    gl.uniform1f(u.value, 0.8)
    blit(pressure.write)
    pressure.swap()

    u = program(P.pressure)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uDivergence, bind(0, divergence))
    for (let i = 0; i < CONFIG.pressureIterations; i++) {
      gl.uniform1i(u.uPressure, bind(1, pressure.read))
      blit(pressure.write)
      pressure.swap()
    }

    u = program(P.gradient)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uPressure, bind(0, pressure.read))
    gl.uniform1i(u.uVelocity, bind(1, velocity.read))
    blit(velocity.write)
    velocity.swap()

    u = program(P.advection)
    gl.uniform2f(u.texelSize, ...velocity.read.texel)
    gl.uniform1i(u.uVelocity, bind(0, velocity.read))
    gl.uniform1i(u.uSource, bind(0, velocity.read))
    gl.uniform1f(u.dt, dt)
    gl.uniform1f(u.dissipation, CONFIG.velocityDissipation)
    blit(velocity.write)
    velocity.swap()

    gl.uniform1i(u.uVelocity, bind(0, velocity.read))
    gl.uniform1i(u.uSource, bind(1, dye.read))
    gl.uniform1f(u.dissipation, CONFIG.dyeDissipation)
    blit(dye.write)
    dye.swap()
  }

  // Układ kół z logo (CSS px) i ten sam ruch co aura CSS: zbliżanie/oddalanie 8 s, kołysanie 6 s, wędrowanie 11 s.
  let diameter = 760
  let centerY = 200
  let t = 0
  const wave = (period: number) => 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / (2 * period)) // 0→1→0 jak „alternate”
  const circles = () => {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    // Spokojnie, jak za szybą: długie cykle, mały zakres ruchu.
    const gap = 0.3125 + (0.26 - 0.3125) * wave(20)
    const tilt = -22 + 44 * wave(16)
    const shiftMax = Math.max(50, w * 0.035)
    const shift = -shiftMax + 2 * shiftMax * wave(26)
    const cx = w / 2 + shift
    return {
      a: { x: cx - diameter * gap, y: centerY + tilt },
      b: { x: cx + diameter * gap, y: centerY - tilt },
      r: diameter / 2,
      w,
      h,
    }
  }

  const render = () => {
    const u = program(P.display)
    const k = canvas.width / (canvas.clientWidth || 1) // CSS px → piksele bufora
    const c = circles()
    gl.uniform2f(u.texelSize, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight)
    gl.uniform1i(u.uTexture, bind(0, dye.read))
    gl.uniform3f(u.band, ...colors.band)
    gl.uniform3f(u.along, ...colors.along)
    gl.uniform3f(u.together, ...colors.together)
    gl.uniform2f(u.uRes, gl.drawingBufferWidth, gl.drawingBufferHeight)
    // GL liczy y od dołu
    gl.uniform2f(u.uA, c.a.x * k, (c.h - c.a.y) * k)
    gl.uniform2f(u.uB, c.b.x * k, (c.h - c.b.y) * k)
    gl.uniform1f(u.uR, c.r * k)
    blit(null)
  }

  // Źródła płynu w środkach kół z logo: delikatny barwnik krąży po małej orbicie.
  let acc = 0
  const sources = (dt: number) => {
    t += dt
    acc += dt
    if (acc < 0.12) return
    acc = 0
    const c = circles()
    const k = 0.14
    const a = t * 0.2
    const ax = c.a.x / c.w + Math.cos(a) * 0.03
    const ay = 1 - c.a.y / c.h + Math.sin(a * 1.3) * 0.08
    const bx = c.b.x / c.w + Math.cos(a + Math.PI) * 0.03
    const by = 1 - c.b.y / c.h + Math.sin(a * 1.3 + Math.PI) * 0.08
    const f = 35
    splat(ax, ay, -Math.sin(a) * f, Math.cos(a) * f, colors.along.map((c) => c * k) as RGB, CONFIG.sourceRadius)
    // Niebieski na ciemnym tle świeci słabiej niż zieleń, więc źródło „Razem” jest mocniejsze.
    splat(bx, by, Math.sin(a) * f, -Math.cos(a) * f, colors.together.map((c) => c * k * 1.5) as RGB, CONFIG.sourceRadius)
  }

  let running = true
  let raf = 0
  let last = performance.now()
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now
    if (!running) return
    sources(dt)
    step(dt * CONFIG.timeScale)
    render()
  }
  raf = requestAnimationFrame(frame)

  return {
    pointer(x, y, dx, dy) {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (!w || !h) return
      const u = x / w
      const v = 1 - y / h
      // Kolor zależy od strony: z lewej zieleń (Po drodze), z prawej błękit (Razem), pośrodku mieszanka.
      const mix = Math.min(1, Math.max(0, u))
      const color = colors.along.map((c, i) => (c * (1 - mix) + colors.together[i] * mix) * 0.14) as RGB
      splat(u, v, (dx / w) * CONFIG.pointerForce, (-dy / h) * CONFIG.pointerForce, color, CONFIG.pointerRadius)
    },
    setLayout(d, cy) {
      diameter = d
      centerY = cy
    },
    setRunning(r) {
      running = r
      last = performance.now()
    },
    resize() {
      if (sizeCanvas()) {
        release()
        allocate()
      }
    },
    destroy() {
      cancelAnimationFrame(raf)
      release()
      // Bez loseContext(): to samo płótno może dostać nową symulację (np. podwójny efekt w StrictMode),
      // a utracony kontekst zwróciłby ją jako „nieobsługiwaną”.
    },
  }
}

/** Kolor CSS (hex) z tokenu → RGB 0–1. */
export function cssColor(name: string): RGB {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const hex = v.startsWith('#') ? v.slice(1) : '000000'
  const n = parseInt(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
