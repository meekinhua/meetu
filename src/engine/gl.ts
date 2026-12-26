export type Tex = { t: WebGLTexture; w: number; h: number };
export type Target = Tex & { fb: WebGLFramebuffer; kind: '8' | '16' };
type U = number | number[] | Float32Array | Tex | { lut: WebGLTexture };

const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

/** Small WebGL2 layer: programs, textures, pooled render targets, fullscreen passes. */
export class GL {
  gl: WebGL2RenderingContext;
  private progs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>();
  private pool: Target[] = [];
  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('This browser does not support WebGL 2, which the editor needs.');
    this.gl = gl;
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  get maxSize() { return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number; }
  private prog(fs: string) {
    let e = this.progs.get(fs); if (e) return e;
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;precision highp sampler3D;in vec2 uv;out vec4 o;\n' + fs]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s) + '\n' + src.slice(0, 200));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
    e = { p, u: new Map() }; this.progs.set(fs, e); return e;
  }
  private params(filter: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  /** Upload a canvas/video/bitmap. Image row 0 is stored at uv.y=0, so uv.y runs down the picture. */
  upload(src: TexImageSource, w: number, h: number, into?: Tex | null): Tex {
    const gl = this.gl, t = into?.t ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); this.params(gl.LINEAR);
    return { t, w, h };
  }
  data(d: Float32Array, w: number, h: number, ch: 2 | 4, linear: boolean, into?: Tex | null): Tex {
    const gl = this.gl, t = into?.t ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, ch === 2 ? gl.RG16F : linear ? gl.RGBA16F : gl.RGBA32F, w, h, 0, ch === 2 ? gl.RG : gl.RGBA, gl.FLOAT, d);
    this.params(linear ? gl.LINEAR : gl.NEAREST); return { t, w, h };
  }
  bytes(d: Uint8Array, w: number, h: number, into?: Tex | null): Tex {
    const gl = this.gl, t = into?.t ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); this.params(gl.LINEAR); return { t, w, h };
  }
  lut(d: Uint8Array, n: number): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
    return t;
  }
  take(w: number, h: number, kind: '8' | '16' = '8'): Target {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const i = this.pool.findIndex(t => t.w === w && t.h === h && t.kind === kind);
    if (i >= 0) return this.pool.splice(i, 1)[0];
    const gl = this.gl, t = gl.createTexture()!, fb = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, kind === '8' ? gl.RGBA8 : gl.RGBA16F, w, h); this.params(gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, w, h, fb, kind };
  }
  give(...ts: (Target | null | undefined)[]) { for (const t of ts) if (t && !this.pool.includes(t)) this.pool.push(t); }
  free(t?: Tex | null) { if (t) this.gl.deleteTexture(t.t); }
  /** Drop pooled targets (after the working size changes) to release GPU memory. */
  trim() { for (const t of this.pool) { this.gl.deleteTexture(t.t); this.gl.deleteFramebuffer(t.fb); } this.pool = []; }
  /** Run a fragment shader into a target, or onto the canvas (flipped upright) when target is null. */
  pass(fs: string, target: Target | null, uni: Record<string, U>) {
    const gl = this.gl, e = this.prog(fs); gl.useProgram(e.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
    let unit = 1;
    for (const k in uni) {
      if (!e.u.has(k)) e.u.set(k, gl.getUniformLocation(e.p, k) ?? gl.getUniformLocation(e.p, k + '[0]'));
      const l = e.u.get(k)!; if (l === null) continue; const v = uni[k];
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (Array.isArray(v)) v.length === 2 ? gl.uniform2fv(l, v) : v.length === 3 ? gl.uniform3fv(l, v) : v.length === 4 ? gl.uniform4fv(l, v) : gl.uniform1fv(l, v);
      else if (v instanceof Float32Array) gl.uniform3fv(l, v);
      else if ('lut' in v) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, v.lut); gl.uniform1i(l, unit++); }
      else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(l, unit++); }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
