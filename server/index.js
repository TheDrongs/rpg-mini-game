import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { battleRoutes } from './routes/battleRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isProduction = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
const port = Number(process.env.PORT ?? 5173);
const host = process.env.HOST ?? '127.0.0.1';

const app = express();

app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/battle', battleRoutes);

if (isProduction) {
  app.use(express.static(path.join(rootDir, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(rootDir, 'dist', 'index.html'));
  });
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root: rootDir,
    server: {
      middlewareMode: true,
      host,
    },
    appType: 'spa',
  });

  app.use(vite.middlewares);
}

app.listen(port, host, () => {
  console.log(`Side RPG server running at http://${host}:${port}`);
});
