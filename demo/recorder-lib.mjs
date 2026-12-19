// Recording engine for the VoiceScore demo.
// - Captures the real Chromium page via the DevTools screencast (lossless-ish JPEG frames at 1920x1080)
// - Draws a visible cursor that follows the REAL Playwright mouse events (headless Chromium has no cursor)
// - Adds lower-third captions as a presentation overlay (does not touch the app's DOM logic)
// - Lets long backend waits (e.g. Whisper analysis) be trimmed from the final cut
// - Encodes to constant 30 FPS H.264 MP4 with ffmpeg
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const OVERLAY_SCRIPT = `
(() => {
  if (window.__demoOverlayInstalled) return;
  window.__demoOverlayInstalled = true;
  const install = () => {
    if (document.getElementById('__demo_cursor')) return;
    const style = document.createElement('style');
    style.textContent = \`
      #__demo_cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
        transform:translate(-3px,-2px);transition:transform .08s ease-out;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
      #__demo_cursor.down{transform:translate(-3px,-2px) scale(.86)}
      .__demo_ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;z-index:2147483646;
        pointer-events:none;border:2px solid rgba(99,102,241,.9);background:rgba(99,102,241,.25);animation:__demo_rip .55s ease-out forwards}
      @keyframes __demo_rip{to{transform:scale(3.2);opacity:0}}
      #__demo_caption{position:fixed;left:36px;bottom:34px;z-index:2147483645;pointer-events:none;
        font-family:'Segoe UI',Inter,system-ui,sans-serif;color:#fff;max-width:760px;
        background:linear-gradient(135deg,rgba(15,23,42,.92),rgba(30,41,59,.88));border-left:4px solid #6366f1;
        border-radius:12px;padding:14px 22px 15px;box-shadow:0 12px 32px rgba(0,0,0,.35);
        opacity:0;transform:translateY(14px);transition:opacity .45s ease,transform .45s ease}
      #__demo_caption.show{opacity:1;transform:translateY(0)}
      #__demo_caption .k{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#a5b4fc;font-weight:700}
      #__demo_caption .t{font-size:22px;font-weight:650;margin-top:3px;line-height:1.25}
      #__demo_caption .s{font-size:15px;color:#cbd5e1;margin-top:4px;line-height:1.35}
      #__demo_card{position:fixed;inset:0;z-index:2147483644;pointer-events:none;display:flex;align-items:center;justify-content:center;
        background:radial-gradient(1200px 700px at 50% 45%,rgba(30,27,75,.86),rgba(2,6,23,.94));opacity:0;transition:opacity .7s ease;
        font-family:'Segoe UI',Inter,system-ui,sans-serif;color:#fff;text-align:center}
      #__demo_card.show{opacity:1}
      #__demo_card .kk{font-size:16px;letter-spacing:.3em;text-transform:uppercase;color:#a5b4fc;font-weight:700}
      #__demo_card .tt{font-size:68px;font-weight:800;margin:14px 0 10px;letter-spacing:-.02em}
      #__demo_card .ss{font-size:24px;color:#cbd5e1;max-width:980px;line-height:1.45}
      #__demo_card .pp{margin-top:30px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
      #__demo_card .pp span{border:1px solid rgba(165,180,252,.45);border-radius:999px;padding:8px 18px;font-size:16px;color:#e0e7ff}
    \`;
    document.documentElement.appendChild(style);
    const c = document.createElement('div');
    c.id = '__demo_cursor';
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 21 L8.2 16.4 L11.6 24 L15 22.5 L11.7 15.1 L19 15.1 Z" fill="#111827" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const pos = window.__demoMouse || { x: 960, y: 540 };
    c.style.left = pos.x + 'px'; c.style.top = pos.y + 'px';
    document.documentElement.appendChild(c);
    window.addEventListener('mousemove', (e) => {
      window.__demoMouse = { x: e.clientX, y: e.clientY };
      c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px';
    }, true);
    window.addEventListener('mousedown', (e) => {
      c.classList.add('down');
      const r = document.createElement('div'); r.className = '__demo_ripple';
      r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
      document.documentElement.appendChild(r); setTimeout(() => r.remove(), 650);
    }, true);
    window.addEventListener('mouseup', () => c.classList.remove('down'), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
`;

export class DemoRecorder {
  constructor(page, outDir) {
    this.page = page;
    this.outDir = outDir;
    this.framesDir = path.join(outDir, 'frames');
    fs.rmSync(this.framesDir, { recursive: true, force: true });
    fs.mkdirSync(this.framesDir, { recursive: true });
    this.frames = []; // { file, t } t = virtual seconds
    this.paused = false;
    this.offset = 0;        // seconds removed from the timeline so far
    this.pauseStart = null; // wall timestamp of pause
    this.mouse = { x: 960, y: 540 };
    this.idx = 0;
    this.lastWall = null;
  }

  async init() {
    await this.page.addInitScript(OVERLAY_SCRIPT);
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', async (f) => {
      try { await this.cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
      const wall = f.metadata.timestamp; // seconds
      this.lastWall = wall;
      if (this.paused) return;
      const file = path.join(this.framesDir, `f${String(this.idx++).padStart(6, '0')}.jpg`);
      fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
      this.frames.push({ file, t: wall - this.offset });
    });
  }

  async start() {
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    this.wallStart = Date.now() / 1000;
  }

  async stop() {
    await sleep(400);
    await this.cdp.send('Page.stopScreencast');
  }

  /** Cut everything from now until resume() out of the final video, except `keep` seconds. */
  pause(keep = 1.2) {
    this.paused = false;
    this._keepUntil = Date.now() / 1000 + keep;
    this._pendingPause = setTimeout(() => {
      this.paused = true;
      this.pauseStart = Date.now() / 1000;
    }, keep * 1000);
  }

  resume() {
    clearTimeout(this._pendingPause);
    if (this.paused && this.pauseStart) {
      this.offset += Date.now() / 1000 - this.pauseStart - 0.15;
    }
    this.paused = false;
    this.pauseStart = null;
  }

  // ---------- overlay helpers ----------
  async ensureOverlay() {
    await this.page.evaluate((m) => { window.__demoMouse = m; }, this.mouse).catch(() => {});
    await this.page.evaluate(OVERLAY_SCRIPT).catch(() => {});
    await this.page.mouse.move(this.mouse.x, this.mouse.y);
  }

  async caption(kicker, title, sub = '', holdMs = 0) {
    await this.page.evaluate(({ kicker, title, sub }) => {
      let el = document.getElementById('__demo_caption');
      if (!el) { el = document.createElement('div'); el.id = '__demo_caption'; document.documentElement.appendChild(el); }
      el.classList.remove('show');
      el.innerHTML = `<div class="k">${kicker}</div><div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}`;
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    }, { kicker, title, sub });
    this._caption = { kicker, title, sub };
    if (holdMs) await sleep(holdMs);
  }

  async hideCaption() {
    this._caption = null;
    await this.page.evaluate(() => document.getElementById('__demo_caption')?.classList.remove('show')).catch(() => {});
  }

  async card(kicker, title, sub, pills = [], holdMs = 3500) {
    await this.page.evaluate(({ kicker, title, sub, pills }) => {
      let el = document.getElementById('__demo_card');
      if (!el) { el = document.createElement('div'); el.id = '__demo_card'; document.documentElement.appendChild(el); }
      el.innerHTML = `<div><div class="kk">${kicker}</div><div class="tt">${title}</div><div class="ss">${sub}</div>
        <div class="pp">${pills.map((p) => `<span>${p}</span>`).join('')}</div></div>`;
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    }, { kicker, title, sub, pills });
    await sleep(holdMs);
    await this.page.evaluate(() => document.getElementById('__demo_card')?.classList.remove('show'));
    await sleep(800);
  }

  // ---------- mouse & keyboard ----------
  // All motion is TIME-based: positions are computed from elapsed wall time, so a slow machine
  // produces fewer intermediate steps instead of a slower movement.
  async moveTo(x, y, ms = 600) {
    const from = { ...this.mouse };
    const dist = Math.hypot(x - from.x, y - from.y);
    const t0 = Date.now();
    for (;;) {
      const k = Math.min(1, (Date.now() - t0) / ms);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
      const arc = Math.sin(Math.PI * k) * Math.min(36, dist * 0.06);
      await this.page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e - arc);
      if (k >= 1) break;
      await sleep(12);
    }
    this.mouse = { x, y };
  }

  async moveToLocator(locator, ms = 650) {
    await locator.scrollIntoViewIfNeeded().catch(() => {});
    const box = await locator.boundingBox();
    if (!box) throw new Error('no bounding box for ' + locator);
    const x = box.x + Math.min(box.width / 2, 160);
    const y = box.y + Math.min(box.height / 2, 24);
    const dist = Math.hypot(x - this.mouse.x, y - this.mouse.y);
    await this.moveTo(x, y, Math.max(300, Math.min(ms, 200 + dist * 0.45)));
    return { x, y };
  }

  async click(locator, { before = 180, after = 500 } = {}) {
    await this.moveToLocator(locator);
    await sleep(before);
    await this.page.mouse.down();
    await sleep(60);
    await this.page.mouse.up();
    await sleep(after);
  }

  /** Types text in small chunks at a fixed visual speed (cps), independent of per-key latency. */
  async type(locator, text, { cps = 32, clear = true } = {}) {
    await this.click(locator, { after: 120 });
    if (clear) {
      await this.page.keyboard.press('Control+A');
      await this.page.keyboard.press('Backspace');
    }
    const t0 = Date.now();
    let i = 0;
    while (i < text.length) {
      const due = Math.min(text.length, Math.max(i + 1, Math.floor(((Date.now() - t0) / 1000) * cps)));
      await this.page.keyboard.insertText(text.slice(i, due));
      i = due;
      await sleep(25);
    }
    await sleep(200);
  }

  async hover(locator, holdMs = 500) {
    await this.moveToLocator(locator);
    await sleep(holdMs);
  }

  /** Smooth, time-based wheel scrolling of whatever is under the cursor. */
  async scroll(totalPx, { durationMs = 1400, x, y } = {}) {
    if (x !== undefined) await this.moveTo(x, y, 350);
    let done = 0;
    const t0 = Date.now();
    for (;;) {
      const k = Math.min(1, (Date.now() - t0) / durationMs);
      const target = Math.round(totalPx * (0.5 - Math.cos(Math.PI * k) / 2));
      if (target !== done) await this.page.mouse.wheel(0, target - done);
      done = target;
      if (k >= 1) break;
      await sleep(16);
    }
    await sleep(250);
  }

  /** Full page load; the blank/loading part of the reload is cut from the video. */
  async goto(url, settleMs = 700) {
    this.pause(0.25);
    await this.page.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
    await this.ensureOverlay();
    if (this._caption) await this.caption(this._caption.kicker, this._caption.title, this._caption.sub);
    await sleep(350);
    this.resume();
    await sleep(settleMs);
  }

  // ---------- encoding ----------
  encode(outFile, { fps = 30, tailSeconds = 1.5 } = {}) {
    if (this.frames.length < 2) throw new Error('no frames captured');
    const lines = [];
    for (let i = 0; i < this.frames.length; i++) {
      const cur = this.frames[i];
      const next = this.frames[i + 1];
      let dur = next ? next.t - cur.t : tailSeconds;
      if (dur <= 0) dur = 0.001;
      if (dur > 8) dur = 8;
      // relative paths: the project path contains spaces/apostrophes that break concat-list quoting
      lines.push(`file 'frames/${path.basename(cur.file)}'`);
      lines.push(`duration ${dur.toFixed(4)}`);
    }
    lines.push(`file 'frames/${path.basename(this.frames[this.frames.length - 1].file)}'`);
    fs.writeFileSync(path.join(this.outDir, 'frames.txt'), lines.join('\n'));
    encodeList(this.outDir, outFile, fps);
  }
}

/** Encode <workDir>/frames.txt (ffmpeg concat list with per-frame durations) to a CFR H.264 MP4. */
export function encodeList(workDir, outFile, fps = 30) {
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'concat', '-safe', '0', '-i', 'frames.txt',
    '-vf', `fps=${fps},scale=1920:1080:flags=lanczos:out_range=tv,format=yuv420p`, '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-tune', 'stillimage',
    '-r', String(fps), '-movflags', '+faststart', 'out.mp4',
  ];
  const r = spawnSync('ffmpeg', args, { cwd: workDir, stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error('ffmpeg failed');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.copyFileSync(path.join(workDir, 'out.mp4'), outFile);
  fs.rmSync(path.join(workDir, 'out.mp4'));
}

export { sleep };
