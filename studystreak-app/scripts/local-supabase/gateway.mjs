// Tiny reverse proxy that mimics the Supabase API gateway for local development:
//   /auth/v1/* -> GoTrue, /rest/v1/* -> PostgREST. Adds permissive CORS for localhost only.
import http from 'node:http';

const routes = [
  ['/auth/v1', 'http://127.0.0.1:54325'],
  ['/rest/v1', 'http://127.0.0.1:54326'],
];

http
  .createServer((req, res) => {
    const origin = req.headers.origin ?? '';
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] ?? '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    const route = routes.find(([prefix]) => req.url?.startsWith(prefix));
    if (!route) return res.writeHead(404).end('not found');
    const target = new URL(req.url.slice(route[0].length) || '/', route[1]);
    const upstream = http.request(
      target,
      { method: req.method, headers: { ...req.headers, host: target.host } },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on('error', () => res.writeHead(502).end('upstream unavailable'));
    req.pipe(upstream);
  })
  .listen(54321, () => console.log('Local Supabase gateway on http://localhost:54321'));
