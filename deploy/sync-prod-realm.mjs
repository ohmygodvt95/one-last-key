// The production realm is the dev realm without its test users.
// `node deploy/sync-prod-realm.mjs` regenerates it; `--check` fails if it is out of date.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const dir = import.meta.dirname;
const dev = JSON.parse(readFileSync(`${dir}/keycloak/realm-my-password.json`, 'utf8'));
delete dev.users;
const want = JSON.stringify(dev, null, 2) + '\n';
const target = `${dir}/keycloak-prod/realm-my-password.json`;

if (process.argv.includes('--check')) {
  const have = existsSync(target) ? readFileSync(target, 'utf8') : '';
  if (have !== want) {
    console.error(`${target} is out of date: run node deploy/sync-prod-realm.mjs`);
    process.exit(1);
  }
  if (JSON.parse(have).users) {
    console.error('production realm must not contain users');
    process.exit(1);
  }
} else {
  writeFileSync(target, want);
  console.log(`wrote ${target}`);
}
