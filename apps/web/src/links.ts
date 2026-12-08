/**
 * The extension as a zip file, served by this site itself (apps/web/Dockerfile builds it into the
 * image). It is installed by hand: unpack, then "Load unpacked" at chrome://extensions.
 */
export const EXTENSION_URL = '/downloads/one-last-key-extension.zip';

/**
 * The contact form (HubSpot). A static page of its own (public/contact.html) with its own CSP
 * (deploy/Caddyfile), so HubSpot's script never runs where the vault does; always opened in a new
 * tab, which does not share this tab's session storage.
 */
export const CONTACT_PATH = '/contact';
