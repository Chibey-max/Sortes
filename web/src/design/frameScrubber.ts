/**
 * Scrubs the story on a canvas so the picture never blanks.
 *
 * Decode happens on off-screen Image objects. The visible canvas is only drawn into
 * after a frame is fully decoded, and only if that frame is close to the playhead —
 * otherwise we keep the last picture so a half-loaded set cannot jump from the hero
 * to the lot flying out. The canvas is filled with the page colour first, so a
 * resize never flashes studio-black.
 */
export class FrameScrubber {
  private ready = new Map<number, HTMLImageElement>();
  private loading = new Map<number, HTMLImageElement>();
  private want = 1;
  private shown = -1;
  private dir = 1;
  private dead = false;
  private paused = false;
  private order: number[] = [];
  private next = 0;
  private inflight = 0;
  private idle = false;
  private busy = 0;
  private ctx: CanvasRenderingContext2D | null;
  private step: number;
  private maxInflight: number;
  private ahead: number;
  private ox: number;
  private oy: number;
  private punched = new Map<number, HTMLCanvasElement>();

  constructor(
    private canvas: HTMLCanvasElement,
    private count: number,
    private url: (n: number) => string,
  ) {
    this.ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
    const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;
    const conn = (navigator as any).connection;
    const slow = !!conn && (conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || ""));
    this.step = slow ? 3 : 1;
    this.maxInflight = slow ? 2 : narrow ? 3 : 4;
    this.ahead = slow ? 2 : 5;
    this.ox = narrow ? 0.7 : 0.78;
    this.oy = narrow ? 0.46 : 0.48;
    const seen = new Set<number>();
    const steps = this.step > 1 ? [8, 4, this.step] : [8, 4, 2, 1];
    for (const s of steps) for (let n = 1; n <= count; n += s) if (!seen.has(n)) { seen.add(n); this.order.push(n); }
    this.fit();
    this.fetch(1, true);
  }

  show(frame: number) {
    const n = Math.max(1, Math.min(this.count, Math.round(frame)));
    if (n !== this.want) this.dir = n > this.want ? 1 : -1;
    this.want = n;
    if (this.dead || this.paused) return;
    this.fetch(n, true);
    for (let i = 1; i <= this.ahead; i++) this.fetch(n + this.dir * i * this.step, true);
    this.fetch(n - this.dir * this.step, true);
    this.present();
    this.markBusy();
  }

  setActive(on: boolean) {
    this.paused = !on;
    if (!on) {
      this.idle = false;
      if (this.busy) { clearTimeout(this.busy); this.busy = 0; }
      return;
    }
    this.markBusy();
  }

  private markBusy() {
    this.idle = false;
    if (this.busy) clearTimeout(this.busy);
    this.busy = window.setTimeout(() => {
      this.busy = 0;
      this.idle = true;
      this.pump();
    }, 280);
  }

  fit() {
    const canvas = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round((canvas.clientWidth || 1120) * dpr));
    const h = Math.max(1, Math.round((canvas.clientHeight || 700) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      if (this.shown > 0) this.blit(this.shown);
      else this.paintBg();
    }
  }

  destroy() {
    this.dead = true;
    this.paused = true;
    if (this.busy) clearTimeout(this.busy);
    for (const im of this.loading.values()) im.src = "";
    this.loading.clear();
    this.ready.clear();
    this.punched.clear();
  }

  private present() {
    const best = this.nearest(this.want);
    if (best < 1 || best === this.shown) return;
    // The exact playhead frame is always allowed (step buttons jump). Anything
    // else has to be next to what we already show, so a coarse preload cannot
    // throw the lot plates onto the intro.
    if (best !== this.want && this.shown > 0) {
      const toWant = Math.abs(best - this.want);
      const fromShown = Math.abs(best - this.shown);
      if (toWant > 4 && fromShown > 4) return;
    }
    this.blit(best);
  }

  private paintBg() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Frames are a 3D render on black. Knock the black out so the canvas is not a visible box. */
  private keyed(n: number, im: HTMLImageElement): HTMLCanvasElement {
    let c = this.punched.get(n);
    if (c) {
      this.punched.delete(n);
      this.punched.set(n, c);
      return c;
    }
    c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d")!;
    x.drawImage(im, 0, 0);
    const img = x.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = d[i] + d[i + 1] + d[i + 2];
      if (l < 30) d[i + 3] = 0;
      else if (l < 78) d[i + 3] = (d[i + 3] * (l - 30) / 48) | 0;
    }
    x.putImageData(img, 0, 0);
    this.punched.set(n, c);
    if (this.punched.size > 16) this.punched.delete(this.punched.keys().next().value!);
    return c;
  }

  private blit(n: number) {
    const im = this.ready.get(n);
    const ctx = this.ctx;
    if (!im || !ctx || !im.naturalWidth) return;
    const src = this.keyed(n, im);
    const cw = this.canvas.width, ch = this.canvas.height;
    const iw = src.width, ih = src.height;
    const ir = iw / ih, cr = cw / ch;
    let dw: number, dh: number, dx: number, dy: number;
    if (ir > cr) { dh = ch; dw = ch * ir; dx = -(dw - cw) * this.ox; dy = 0; }
    else { dw = cw; dh = cw / ir; dx = 0; dy = -(dh - ch) * this.oy; }
    this.paintBg();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, dx, dy, dw, dh);
    this.shown = n;
  }

  private nearest(n: number) {
    if (this.ready.has(n)) return n;
    let best = -1;
    let bestD = 1e9;
    const cap = this.shown > 0 ? 12 : 1e9;
    for (const k of this.ready.keys()) {
      const d = Math.abs(k - n);
      if (d < bestD && d <= cap) { best = k; bestD = d; }
    }
    if (best > 0) return best;
    return this.shown;
  }

  private pump() {
    if (!this.idle) return;
    while (!this.dead && !this.paused && this.inflight < this.maxInflight && this.next < this.order.length) {
      this.fetch(this.order[this.next++], false);
    }
  }

  private fetch(n: number, urgent: boolean) {
    n = Math.max(1, Math.min(this.count, Math.round(n)));
    if (this.dead || this.ready.has(n) || this.loading.has(n)) return;
    if (this.paused && !urgent) return;
    if (this.inflight >= (urgent ? this.maxInflight + 2 : this.maxInflight)) return;
    const im = new Image();
    im.decoding = "async";
    this.loading.set(n, im);
    this.inflight++;
    const done = (ok: boolean) => {
      this.loading.delete(n);
      this.inflight--;
      if (this.dead) return;
      if (ok && im.naturalWidth) {
        this.ready.set(n, im);
        this.present();
      }
      this.pump();
    };
    im.onload = () => { im.decode().then(() => done(true), () => done(im.naturalWidth > 0)); };
    im.onerror = () => done(false);
    im.src = this.url(n);
  }
}
