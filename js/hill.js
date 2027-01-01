// The hill: Pranav's BEFORE picture grows, plant by plant, into his AFTER picture.
// One WebGL canvas. Each frame is drawn into an offscreen picture at AFTER's own size
// (ground first, then the plants back to front), then that picture is fitted to the screen.
// Nothing is redrawn while nothing changes.
(function () {
  'use strict';

  const VS_QUAD = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv=aPos; gl_Position=vec4(aPos*2.0-1.0,0.0,1.0); }`;

  const PREC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

  // Ground. BEFORE everywhere at the start. Each open area of ground (a meadow, the sky)
  // crossfades to AFTER's own ground as one piece once every plant next to it has grown:
  // maps.g is the middle of that fade, maps.b its half width. Where a plant stands (maps.r)
  // the ground stays BEFORE; the grown plant covers it.
  const FS_GROUND = PREC + `
uniform sampler2D uBefore, uAfter, uMaps;
uniform float uP;
varying vec2 vUv;
void main(){
  vec3 b=texture2D(uBefore,vUv).rgb;
  vec3 a=texture2D(uAfter,vUv).rgb;
  vec4 m=texture2D(uMaps,vUv);
  vec3 ground=mix(a,b,m.r);
  float s=smoothstep(m.g-m.b,m.g+m.b,uP);
  gl_FragColor=vec4(mix(b,ground,s),1.0);
}`;

  // A plain copy of one picture, used by the exactness check.
  const FS_COPY = PREC + `
uniform sampler2D uTex; varying vec2 vUv;
void main(){ gl_FragColor=vec4(texture2D(uTex,vUv).rgb,1.0); }`;

  // Plants. Each is a quad cut from AFTER with its own soft mask, scaled from its base while it grows.
  const VS_PLANT = `
attribute vec2 aSrc, aBase, aAtl, aState;
uniform vec2 uImg;
varying vec2 vSrc, vAtl;
varying float vA, vDry;
void main(){
  float g=aState.x;
  float e=1.0-pow(1.0-g,3.0);
  vec2 sc=1.0-(1.0-e)*vec2(0.88,0.94);
  vec2 p=aBase+(aSrc-aBase)*sc;
  gl_Position = g>0.0 ? vec4(p/uImg*2.0-1.0,0.0,1.0) : vec4(2.0,2.0,2.0,1.0);
  vSrc=aSrc; vAtl=aAtl;
  vA=smoothstep(0.0,0.3,g);
  vDry=aState.y;
}`;

  const FS_PLANT = PREC + `
uniform sampler2D uAfter, uMask;
uniform vec2 uImg, uAtlas;
varying vec2 vSrc, vAtl;
varying float vA, vDry;
void main(){
  vec3 c=texture2D(uAfter,vSrc/uImg).rgb;
  float m=texture2D(uMask,vAtl/uAtlas).r;
  float l=dot(c,vec3(0.3,0.59,0.11));
  vec3 dry=l*vec3(1.32,1.02,0.6)+vec3(0.07,0.035,0.0);
  gl_FragColor=vec4(mix(c,dry,vDry),m*vA);
}`;

  // Screen. The picture fills the screen; on wide screens it stands in the middle
  // and fades into a soft blur of itself.
  const FS_SCREEN = PREC + `
uniform sampler2D uStage, uAmbB, uAmbA;
uniform vec2 uView, uImg;
uniform vec3 uRect;
uniform float uP, uFade;
void main(){
  vec2 fc=vec2(gl_FragCoord.x,uView.y-gl_FragCoord.y);
  vec2 ip=(fc-uRect.xy)/uRect.z;
  vec2 uv=ip/uImg;
  // beside the picture, the hill carries on as a mirror of its own edges (plants there grow too);
  // far out on very wide screens it fades into a soft blur, before the mirror would reach the walkers
  float mx=mod(uv.x,2.0); mx=mx>1.0?2.0-mx:mx;
  vec3 st=texture2D(uStage,vec2(mx,clamp(uv.y,0.0,1.0))).rgb;
  vec2 bu=clamp(uv,0.0,1.0);
  vec3 back=mix(texture2D(uAmbB,bu).rgb,texture2D(uAmbA,bu).rgb,uP);
  float ext=max(-uv.x,uv.x-1.0);
  float f=1.0-smoothstep(0.28,0.37,ext);
  gl_FragColor=vec4(mix(back,st,f),1.0);
}`;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(gl, vs, fs, attribs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }

  async function loadBitmap(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not load ' + url);
    const blob = await res.blob();
    if (self.createImageBitmap) {
      try { return await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { /* fall back */ }
    }
    return await new Promise((ok, bad) => {
      const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('Could not decode ' + url));
      im.src = URL.createObjectURL(blob);
    });
  }

  class Hill {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false })
        || canvas.getContext('experimental-webgl');
      if (!gl) throw new Error('This browser cannot draw the hill (WebGL is off).');
      this.gl = gl;
      this.p = 0;
      this.dirty = true;
      this.raf = 0;
      this.dpr = 1;
    }

    async load(base) {
      const gl = this.gl;
      const [meta, before, after, maps, masks, ambB, ambA] = await Promise.all([
        fetch(base + 'plants.json').then(r => r.json()),
        loadBitmap(base + 'before.png'), loadBitmap(base + 'after.webp'),
        loadBitmap(base + 'maps.png'), loadBitmap(base + 'masks.png'),
        loadBitmap(base + 'ambient-before.png'), loadBitmap(base + 'ambient-after.png')]);
      this.meta = meta;
      this.W = meta.width; this.H = meta.height;
      this.span = meta.growSpan;
      this.plants = meta.plants;
      this.state = new Float32Array(this.plants.length * 2); // grow, dry per plant

      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      const tex = (img) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        return t;
      };
      this.tBefore = tex(before); this.tAfter = tex(after); this.tMaps = tex(maps);
      this.tMask = tex(masks); this.tAmbB = tex(ambB); this.tAmbA = tex(ambA);

      // offscreen picture at AFTER's size
      this.tStage = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tStage);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.W, this.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tStage, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      this.pGround = program(gl, VS_QUAD, FS_GROUND, ['aPos']);
      this.pCopy = program(gl, VS_QUAD, FS_COPY, ['aPos']);
      this.pScreen = program(gl, VS_QUAD, FS_SCREEN, ['aPos']);
      this.pPlant = program(gl, VS_PLANT, FS_PLANT, ['aSrc', 'aBase', 'aAtl', 'aState']);

      this.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);

      // static plant geometry: 6 vertices per plant, already in back-to-front order
      const n = this.plants.length;
      const geo = new Float32Array(n * 6 * 6);
      let k = 0;
      this.plants.forEach(pl => {
        const [x0, y0, x1, y1] = pl.src, [ax, ay] = pl.atlas, [bx, by] = pl.base;
        for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x0, y1], [x1, y0], [x1, y1]]) {
          geo[k++] = cx; geo[k++] = cy; geo[k++] = bx; geo[k++] = by;
          geo[k++] = cx - x0 + ax; geo[k++] = cy - y0 + ay;
        }
      });
      this.geo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.geo);
      gl.bufferData(gl.ARRAY_BUFFER, geo, gl.STATIC_DRAW);
      this.stateVerts = new Float32Array(n * 6 * 2);
      this.stateBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stateBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.stateVerts, gl.DYNAMIC_DRAW);

      this.resize();
      this.setProgress(0);
    }

    get count() { return this.plants.length; }

    // Slider mode: one number for the whole hill, 0 to 1.
    setProgress(p) {
      this.p = Math.min(1, Math.max(0, p));
      const s = this.span;
      this.plants.forEach((pl, i) => {
        this.state[i * 2] = Math.min(1, Math.max(0, (this.p - pl.start) / s));
      });
      this.invalidate();
    }

    // How many plants have fully grown at the current progress.
    grownCount() {
      let c = 0;
      for (let i = 0; i < this.plants.length; i++) if (this.state[i * 2] >= 1) c++;
      return c;
    }

    // Later steps: drive each plant on its own (grow 0..1, dry 0..1).
    setPlant(i, grow, dry) {
      this.state[i * 2] = grow; this.state[i * 2 + 1] = dry || 0; this.invalidate();
    }

    resize() {
      const c = this.canvas;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      this.dpr = dpr;
      // Fit: fill the screen; when the screen is too wide, keep the hill whole below a
      // little sky and let it fade into a blur of itself at the sides.
      const iw = this.W, ih = this.H;
      const cover = Math.max(w / iw, h / ih);
      const KEEP = 0.82;
      let s, ox, oy, fade = 0;
      if (h / (ih * cover) >= KEEP) {
        s = cover; ox = (w - iw * s) / 2; oy = h - ih * s;
      } else {
        s = h / (KEEP * ih); ox = (w - iw * s) / 2; oy = h - ih * s;
        fade = iw * 0.07;
      }
      this.rect = [ox, oy, s]; this.fade = fade;
      // where the hill's ridge sits on screen, in CSS px (for laying out text)
      this.layout = { top: oy / dpr, scale: s / dpr, left: ox / dpr, width: iw * s / dpr };
      this.invalidate();
    }

    invalidate() {
      this.dirty = true;
      if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.dirty) this.draw(); });
    }

    drawStage() {
      const gl = this.gl, n = this.plants.length;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.viewport(0, 0, this.W, this.H);
      gl.disable(gl.BLEND);
      // ground
      let pr = this.pGround;
      gl.useProgram(pr.p);
      this.bindTex(pr.u.uBefore, this.tBefore, 0); this.bindTex(pr.u.uAfter, this.tAfter, 1); this.bindTex(pr.u.uMaps, this.tMaps, 2);
      gl.uniform1f(pr.u.uP, this.p);
      this.drawQuad();
      // plants
      for (let i = 0; i < n; i++) {
        const g = this.state[i * 2], d = this.state[i * 2 + 1];
        for (let v = 0; v < 6; v++) { this.stateVerts[(i * 6 + v) * 2] = g; this.stateVerts[(i * 6 + v) * 2 + 1] = d; }
      }
      pr = this.pPlant;
      gl.useProgram(pr.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.bindTex(pr.u.uAfter, this.tAfter, 0); this.bindTex(pr.u.uMask, this.tMask, 1);
      gl.uniform2f(pr.u.uImg, this.W, this.H);
      gl.uniform2f(pr.u.uAtlas, this.meta.atlas[0], this.meta.atlas[1]);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.geo);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 8);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stateBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.stateVerts);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 8, 0);
      gl.drawArrays(gl.TRIANGLES, 0, n * 6);
      gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3);
      gl.disable(gl.BLEND);
    }

    draw() {
      this.dirty = false;
      const gl = this.gl;
      this.drawStage();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      const pr = this.pScreen;
      gl.useProgram(pr.p);
      this.bindTex(pr.u.uStage, this.tStage, 0); this.bindTex(pr.u.uAmbB, this.tAmbB, 1); this.bindTex(pr.u.uAmbA, this.tAmbA, 2);
      gl.uniform2f(pr.u.uView, this.canvas.width, this.canvas.height);
      gl.uniform2f(pr.u.uImg, this.W, this.H);
      gl.uniform3f(pr.u.uRect, this.rect[0], this.rect[1], this.rect[2]);
      gl.uniform1f(pr.u.uP, this.p); gl.uniform1f(pr.u.uFade, this.fade);
      this.drawQuad();
    }

    bindTex(loc, t, unit) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit);
    }
    drawQuad() {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Exactness check: draw the hill at 0% and 100% at AFTER's own size and compare,
    // pixel for pixel, with BEFORE and AFTER drawn straight from their files.
    check() {
      const gl = this.gl, W = this.W, H = this.H, keep = this.p;
      const read = () => { const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      const copy = (t) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
        gl.useProgram(this.pCopy.p); this.bindTex(this.pCopy.u.uTex, t, 0); this.drawQuad(); return read();
      };
      const cmp = (a, b) => { let mx = 0, off = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { off++; if (d > mx) mx = d; } } return { maxDiff: mx, pixelsOff: off, pixels: W * H }; };
      this.setProgress(1); this.drawStage(); const full = read();
      const refA = copy(this.tAfter);
      this.setProgress(0); this.drawStage(); const empty = read();
      const refB = copy(this.tBefore);
      this.setProgress(keep);
      return { atFull: cmp(full, refA), atStart: cmp(empty, refB) };
    }
  }

  window.Hill = Hill;
})();
