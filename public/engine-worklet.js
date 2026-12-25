/* Four-stroke engine synthesiser: exhaust pulses per cylinder in firing order, run through tuned pipes, a silencer, intake roar and valve-train noise. */
class EngineSynth extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 12000, automationRate: 'k-rate' }, { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'on', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() {
    super(); this.ph = 0; this.rpm = 0; this.load = 0; this.lv = 0; this.a = new Float32Array(4096); this.b = new Float32Array(4096); this.i = 0; this.lp = [0, 0, 0, 0, 0, 0, 0, 0]; this.dc = 0; this.dx = 0; this.pop = 0; this.seed = 1;
    this.set({ layout: 'i4', cyl: 4, low: .5, rasp: .5, intake: .5, muff: .5 }); this.port.onmessage = e => this.set(e.data);
  }
  set(c) {
    this.c = c; const n = c.cyl; this.fire = []; const even = Array.from({ length: n }, (_, i) => i / n);
    /* bank assignment: a cross-plane V8 fires L R L L R L R R, which is where the burble comes from */
    const bank = c.layout === 'v8' ? [0, 1, 0, 0, 1, 0, 1, 1] : c.layout === 'v6' || c.layout === 'f6' ? [0, 1, 0, 1, 0, 1] : even.map(() => 0); this.fire = even.map((p, i) => ({ p, b: bank[i % bank.length], g: 1 + (Math.sin(i * 12.9) * .5) * (c.layout === 'i4' ? .16 : .10), j: 1 }));
    this.d1 = Math.floor(sampleRate / (58 + 52 * (1 - c.low))); this.d2 = Math.floor(this.d1 * (c.layout === 'v8' ? 1.23 : 1.07)); this.cut = 520 + 2600 * (1 - c.muff); this.pk = n >= 6 ? 1.0 : .82;
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 2147483648 - 1; }
  process(_, outputs, p) {
    const o = outputs[0][0], c = this.c, sr = sampleRate, N = o.length, L = this.lp; const tr = p.rpm[0], tl = p.load[0], on = p.on[0]; if (on < .001 && this.lv < .0005) { o.fill(0); return true; }
    const kl = 1 - Math.exp(-6.2832 * this.cut * (0.55 + tl * .9) / sr), kh = 1 - Math.exp(-6.2832 * (1400 + 2600 * c.rasp) / sr), ki = 1 - Math.exp(-6.2832 * (260 + 900 * c.intake) / sr), kn = 1 - Math.exp(-6.2832 * 2600 / sr);
    for (let n = 0; n < N; n++) {
      this.rpm += (tr - this.rpm) * .0022; this.load += (tl - this.load) * .0018; this.lv += (on - this.lv) * .0009; const f = this.rpm / 120, l = this.load, pr = this.ph; this.ph += f / sr * (1 + this.rnd() * .012); let wrap = false; if (this.ph >= 1) { this.ph -= 1; wrap = true; }
      let e0 = 0, e1 = 0, tick = 0; const cyc = 1 / Math.max(f, 3), sharp = 230 + 520 * l + this.rpm * .05;
      for (let k = 0; k < this.fire.length; k++) { const q = this.fire[k]; let d = this.ph - q.p; if (d < 0) d += 1; if ((wrap ? 0 : pr) <= q.p && this.ph > q.p) { q.j = 1 + this.rnd() * (.05 + .10 * (1 - l) + (this.rpm < 1300 ? .10 : 0)); if (l < .08 && this.rpm > 3200 && c.rasp > .65 && Math.random() < .035) this.pop = 1; } const t = d * cyc; const x = t * sharp; const a = q.g * q.j * (x < 1 ? x * (2 - x) : Math.exp(-(x - 1) * .85)) - .22 * Math.exp(-Math.pow((t * sharp - 6) * .35, 2)); if (q.b) e1 += a; else e0 += a; tick += Math.exp(-t * 2600); }
      const amp = .28 + .72 * l; const nz = this.rnd(); let s0 = e0 * amp, s1 = e1 * amp; if (this.pop > .01) { s0 += nz * this.pop * 2.2; this.pop *= .9982; }
      const i = this.i, da = this.a[(i - this.d1 + 4096) & 4095], db = this.b[(i - this.d2 + 4096) & 4095]; L[0] += (da - L[0]) * .42; L[1] += (db - L[1]) * .42; const xa = s0 * .55 - L[0] * .58 + L[1] * .10, xb = s1 * .55 - L[1] * .58 + L[0] * .10; this.a[i] = xa; this.b[i] = xb; this.i = (i + 1) & 4095;
      let y = xa + xb; L[2] += (y - L[2]) * kl; L[3] += (L[2] - L[3]) * kl; const body = L[3]; L[4] += (y - L[4]) * kh; const bright = (y - L[4]) * .0 + (L[4] - L[2]) * c.rasp * (.35 + l); L[5] += (nz * (e0 + e1) - L[5]) * ki; L[6] += (nz - L[6]) * kn; const mech = (nz - L[6]) * tick * .035 * (.5 + this.rpm / 6000);
      y = body * this.pk * 1.5 + bright * .8 + L[5] * c.intake * l * 1.1 * Math.min(1, this.rpm / 2500) + mech; y = Math.tanh(y * (1.1 + c.rasp * l * 1.3)) * .75; const hp = y - this.dx + .9965 * this.dc; this.dx = y; this.dc = hp; o[n] = hp * this.lv;
    } return true;
  }
}
registerProcessor('engine-synth', EngineSynth);
