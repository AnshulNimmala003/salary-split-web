import { existsSync } from 'node:fs';
import { join } from 'node:path';

import express, { type ErrorRequestHandler } from 'express';

import type { Db } from './db';
import { HttpError } from './errors';
import { expenseRepository } from './repositories/expenses';
import { loanRepository } from './repositories/loans';
import { settingsRepository } from './repositories/settings';
import { expenseRoutes } from './routes/expenses';
import { loanRoutes } from './routes/loans';
import { overviewRoutes } from './routes/overview';
import { settingsRoutes } from './routes/settings';

/**
 * Builds the app around a database, so tests can use an in-memory one.
 * Layers: routes (HTTP in/out) -> shared business rules -> repositories (SQL).
 */
export function createApp(db: Db, { clientDir }: { clientDir?: string } = {}) {
  const expenses = expenseRepository(db);
  const settings = settingsRepository(db);
  const loans = loanRepository(db);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/expenses', expenseRoutes(expenses));
  app.use('/api/settings', settingsRoutes(settings));
  app.use('/api/loans', loanRoutes(loans));
  app.use('/api/overview', overviewRoutes(expenses, settings, loans));
  /** "Clear all data" in Settings: every expense, EMI and setting, in one transaction. */
  app.delete('/api/data', (_req, res) => {
    db.transaction(() => {
      expenses.clear();
      loans.clear();
      settings.clear();
    })();
    res.status(204).end();
  });
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found.')));

  // In production the built React app is served from here; in development Vite serves it.
  if (clientDir && existsSync(join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    app.get('/{*path}', (_req, res) => res.sendFile(join(clientDir, 'index.html')));
  }

  const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, fields: err.fields });
    } else if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'The request body is not valid JSON.' });
    } else if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'The request is too large.' });
    } else {
      // Unexpected: log the details, but don't leak them to the client.
      console.error(err);
      res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
    }
  };
  app.use(handleError);

  return app;
}
