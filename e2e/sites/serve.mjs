// Serves the test sites on two origins: http://127.0.0.1:8090 and http://localhost:8091
// (ports from E2E_SITE_A_PORT / E2E_SITE_B_PORT).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = import.meta.dirname;
const portA = Number(process.env.E2E_SITE_A_PORT ?? 8090);
const portB = Number(process.env.E2E_SITE_B_PORT ?? 8091);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    // Form targets: "log in" and show a follow-up page.
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><title>Welcome</title><h1>Đã đăng nhập</h1>');
    return;
  }
  const file = normalize(join(root, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  // Pages that embed the other origin name its default port; follow the configured one.
  const body = readFileSync(file);
  res.end(extname(file) === '.html' ? body.toString().replaceAll('http://localhost:8091', `http://localhost:${portB}`) : body);
}

createServer(handler).listen(portA, '127.0.0.1');
createServer(handler).listen(portB, 'localhost');
