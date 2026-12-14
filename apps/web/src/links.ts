/**
 * The extension on the Chrome Web Store (Edge, Brave and other Chromium browsers install from it too).
 * Always opened in a new tab.
 */
export const EXTENSION_URL = 'https://chromewebstore.google.com/detail/one-last-key/mempjfbmfkmmclhkkimildfjnliingbn';

/**
 * The contact form (HubSpot). A static page of its own (public/contact.html) with its own CSP
 * (deploy/Caddyfile), so HubSpot's script never runs where the vault does; always opened in a new
 * tab, which does not share this tab's session storage.
 */
export const CONTACT_PATH = '/contact';

/** The introduction video on YouTube: the page's link to it, opened in a new tab before the app has loaded. */
export const VIDEO_URL = 'https://www.youtube.com/watch?v=60y-wdzLPcA';
/**
 * The same video, played in place once the app is running. youtube-nocookie.com: YouTube sets no
 * cookies until it plays, and nothing of YouTube loads until the visitor clicks (deploy/Caddyfile lets it in frame-src).
 */
export const VIDEO_EMBED = 'https://www.youtube-nocookie.com/embed/60y-wdzLPcA?autoplay=1&rel=0';

/** The source code on GitHub (source-available under FSL-1.1-ALv2, see LICENSE.md). Always opened in a new tab. */
export const SOURCE_URL = 'https://github.com/ohmygodvt95/one-last-key';
