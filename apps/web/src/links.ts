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
