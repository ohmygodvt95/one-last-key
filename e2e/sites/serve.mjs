// Serves the test sites on two origins: http://127.0.0.1:8090 and http://localhost:8091.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = import.meta.dirname;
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
  createReadStream(file).pipe(res);
}

createServer(handler).listen(8090, '127.0.0.1');
createServer(handler).listen(8091, 'localhost');
