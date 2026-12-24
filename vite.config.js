import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function studioPublishPlugin(isStudioMode = false) {
  return {
    name: 'studio-publish-level',
    configureServer(server) {
      if (isStudioMode) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.statusCode = 302;
            res.setHeader('Location', '/studio.html');
            res.end();
            return;
          }
          next();
        });
      }
      server.middlewares.use('/__studio/publish-level', (req, res, next) => {
        if (req.method !== 'POST') return next();
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            const levelDef = JSON.parse(body);
            const levelsPath = path.resolve(process.cwd(), 'src/game/levels.js');
            const src = fs.readFileSync(levelsPath, 'utf8');
            const idMatches = [...src.matchAll(/\bid:\s*(\d+)/g)];
            const nextId = idMatches.length ? Math.max(...idMatches.map((m) => Number(m[1]))) + 1 : 1;
            const entry = { ...levelDef, id: nextId };
            const levelsAnchor = src.indexOf('export const LEVELS');
            const insertIdx = levelsAnchor !== -1 ? src.indexOf('\n];', levelsAnchor) : -1;
            if (insertIdx === -1) throw new Error('Could not locate LEVELS array end in src/game/levels.js');
            const serialized = `\n  ${JSON.stringify(entry)},`;
            const updated = src.slice(0, insertIdx) + serialized + src.slice(insertIdx);
            fs.writeFileSync(levelsPath, updated, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true, id: nextId }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: err.message }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [studioPublishPlugin(mode === 'studio')],
  server: mode === 'studio' ? { open: '/studio.html' } : undefined,
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        studio: 'studio.html',
      },
    },
  },
}));
