import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import session from 'express-session';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import passport from 'passport';
import cookieParser from 'cookie-parser';

import { initDatabase, seedPlayersIfEmpty } from './lib/db';
import './lib/auth';

import authRouter from './routes/auth';
import leaguesRouter from './routes/leagues';
import rostersRouter from './routes/rosters';
import lineupsRouter from './routes/lineups';
import playersRouter from './routes/players';
import aiRouter from './routes/ai';
import billingRouter from './routes/billing';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function start() {
  const app = express();

  app.use(morgan('dev'));
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Sessions
  const SESSION_SECRET = process.env.SESSION_SECRET || 'dev_secret_change_me';
  app.use(
    session({
      secret: SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: process.env.NODE_ENV === 'production' ? 'lax' : 'lax'
      }
    })
  );

  // Passport
  app.use(passport.initialize());
  app.use(passport.session());

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, env: process.env.NODE_ENV || 'development' });
  });

  // Routers
  app.use('/api/auth', authRouter);
  app.use('/api/leagues', leaguesRouter);
  app.use('/api/rosters', rostersRouter);
  app.use('/api/lineups', lineupsRouter);
  app.use('/api/players', playersRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/billing', billingRouter);

  // Database init + seed
  await initDatabase();
  await seedPlayersIfEmpty();

  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || (isProd ? 5000 : 3000);

  if (!isProd) {
    // Vite dev middleware
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: path.resolve(__dirname, '..', 'client'),
      server: { middlewareMode: true },
      appType: 'custom'
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        let url = req.originalUrl;
        if (url.startsWith('/api')) return next();
        const indexHtmlPath = path.resolve(__dirname, '..', 'client', 'index.html');
        let template = await vite.transformIndexHtml(url, await (await import('fs/promises')).readFile(indexHtmlPath, 'utf-8'));
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  } else {
    // Static serve built client
    const publicDir = path.resolve(__dirname, '..', 'dist', 'public');
    app.use(express.static(publicDir));
    app.get('*', (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  });

  app.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`DreamRealm server listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server', err);
  process.exit(1);
});