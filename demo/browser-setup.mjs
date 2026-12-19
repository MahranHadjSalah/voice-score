// Shared browser setup for the demo recorder.
// The React app calls the API at http://localhost:8000 (hard-coded in frontend/src/shared/api/http.js).
// On this machine port 8000 is used by another project, so the VoiceScore backend runs on BACKEND_PORT
// and the recording browser transparently forwards localhost:8000 traffic to it. No app code is changed.
import { chromium } from 'playwright';

export const APP_URL = process.env.APP_URL || 'http://voicescore.localhost:3003';
export const BACKEND_PORT = process.env.BACKEND_PORT || '8010';

export async function launch({ headless = true } = {}) {
  const browser = await chromium.launch({
    headless,
    args: ['--hide-scrollbars', '--disable-features=Translate', '--force-color-profile=srgb', '--font-render-hinting=none'],
  });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    locale: 'en-GB',
    timezoneId: 'Africa/Tunis',
    colorScheme: 'light',
  });
  if (BACKEND_PORT !== '8000') {
    await context.route(/^https?:\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
      const url = route.request().url().replace(/:(8000)\//, `:${BACKEND_PORT}/`).replace('://localhost:', '://127.0.0.1:');
      return route.continue({ url });
    });
    // WebSockets (Desktop live monitor): rewrite the target port inside the recording browser.
    await context.addInitScript((port) => {
      const Native = window.WebSocket;
      const Patched = function (url, protocols) {
        const u = String(url).replace(/^(wss?:\/\/)(localhost|127\.0\.0\.1):8000\//, `$1127.0.0.1:${port}/`);
        return protocols === undefined ? new Native(u) : new Native(u, protocols);
      };
      Patched.prototype = Native.prototype;
      Object.assign(Patched, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
      window.WebSocket = Patched;
    }, BACKEND_PORT);
  }
  const page = await context.newPage();
  return { browser, context, page };
}
