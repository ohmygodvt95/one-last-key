import { registrableDomain } from './domain';

/**
 * Registrable domains of well-known services that offer app-based two-factor codes (TOTP).
 * Bundled so the "2FA available" check never asks the network; it is a hint, not a complete
 * directory. Keep it sorted.
 */
export const TOTP_DOMAINS: readonly string[] = [
  '1password.com', 'adobe.com', 'airbnb.com', 'amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.co.jp', 'apple.com', 'asana.com', 'atlassian.com',
  'atlassian.net', 'autodesk.com', 'backblaze.com', 'binance.com', 'bitbucket.org', 'bitfinex.com', 'bitwarden.com', 'booking.com', 'box.com', 'canva.com',
  'cloudflare.com', 'coinbase.com', 'crowdin.com', 'digitalocean.com', 'discord.com', 'docker.com', 'dropbox.com', 'ea.com', 'ebay.com', 'epicgames.com',
  'etsy.com', 'evernote.com', 'facebook.com', 'fastmail.com', 'figma.com', 'fiverr.com', 'gandi.net', 'github.com', 'gitlab.com', 'godaddy.com',
  'google.com', 'grammarly.com', 'heroku.com', 'hetzner.com', 'hubspot.com', 'ifttt.com', 'indeed.com', 'instagram.com', 'intuit.com', 'jetbrains.com',
  'kickstarter.com', 'kraken.com', 'lastpass.com', 'linkedin.com', 'linode.com', 'live.com', 'mailchimp.com', 'mega.nz', 'microsoft.com', 'mongodb.com',
  'namecheap.com', 'netlify.com', 'nintendo.com', 'notion.so', 'npmjs.com', 'nvidia.com', 'okta.com', 'okx.com', 'openai.com', 'outlook.com',
  'ovh.com', 'ovhcloud.com', 'patreon.com', 'paypal.com', 'pinterest.com', 'playstation.com', 'proton.me', 'protonmail.com', 'pypi.org', 'reddit.com',
  'robinhood.com', 'rockstargames.com', 'salesforce.com', 'samsung.com', 'sentry.io', 'shopee.vn', 'shopify.com', 'slack.com', 'snapchat.com', 'sony.com',
  'squarespace.com', 'stackexchange.com', 'stackoverflow.com', 'steampowered.com', 'stripe.com', 'tiktok.com', 'trello.com', 'tumblr.com', 'tutanota.com', 'twilio.com',
  'twitch.tv', 'twitter.com', 'uber.com', 'ubisoft.com', 'upwork.com', 'vercel.com', 'vimeo.com', 'wise.com', 'wordpress.com', 'x.com',
  'xero.com', 'yahoo.com', 'zendesk.com', 'zoho.com', 'zoom.us',
];

const SET = new Set(TOTP_DOMAINS);

/** Whether the site of a URL (or bare host) is known to support TOTP two-factor codes. */
export function supportsTotp(url: string): boolean {
  const d = registrableDomain(url);
  return !!d && SET.has(d);
}
