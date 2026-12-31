import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleWishesQuery, handleVerifyPin } from './server/wish-handlers.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function createApiMiddleware(env) {
  const expectedPin = env.CREATOR_PIN || process.env.CREATOR_PIN || '';
  return async function localApiMiddleware(req, res, next) {
    if (!req.url || !req.url.startsWith('/api/')) return next();
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/wishes') {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.setHeader('Allow', 'GET');
          return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
        }
        const result = handleWishesQuery(
          {
            name: url.searchParams.get('name') || '',
            lang: url.searchParams.get('lang') || 'fr',
            tier: url.searchParams.get('tier') || '',
            pin: url.searchParams.get('pin') || '',
          },
          { expectedPin },
        );
        return sendJson(res, result.status, result.body);
      }
      if (url.pathname === '/api/verify-pin') {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          return sendJson(res, 405, { ok: false });
        }
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
          if (raw.length > 4096) raw = raw.slice(0, 4096);
        });
        req.on('end', () => {
          let body = {};
          try { body = JSON.parse(raw || '{}'); } catch { body = {}; }
          const result = handleVerifyPin(body, { expectedPin });
          sendJson(res, result.status, result.body);
        });
        return undefined;
      }
      return next();
    } catch {
      return sendJson(res, 500, { ok: false, error: 'Internal server error' });
    }
  };
}

function localApiPlugin(env) {
  const middleware = createApiMiddleware(env);
  return {
    name: 'wish-hub-local-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), localApiPlugin(env)],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            supabase: ['@supabase/supabase-js'],
          },
        },
      },
    },
  };
});
