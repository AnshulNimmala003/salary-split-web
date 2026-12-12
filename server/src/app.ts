import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { createService, ServiceError } from '@salary-split/shared/core/service';
import express, { Router, type ErrorRequestHandler } from 'express';

import { sqlFor, type Db } from './db';

/**
 * The HTTP layer only: each route reads the request, calls the shared service (validation, rules and
 * SQL, the same code the phone app runs) and sends back the result. Built around a database so tests
 * can use an in-memory one.
 */
export function createApp(db: Db, { clientDir }: { clientDir?: string } = {}) {
  const service = createService(sqlFor(db));

  const expenses = Router();
  expenses.get('/', async (req, res) => {
    res.json(await service.listExpenses(req.query));
  });
  expenses.get('/:id', async (req, res) => {
    res.json(await service.getExpense(req.params.id));
  });
  expenses.post('/', async (req, res) => {
    res.status(201).json(await service.createExpense(req.body));
  });
  expenses.put('/:id', async (req, res) => {
    res.json(await service.updateExpense(req.params.id, req.body));
  });
  expenses.delete('/:id', async (req, res) => {
    await service.deleteExpense(req.params.id);
    res.status(204).end();
  });

  /** The month can come from the query (?month=YYYY-MM) or, when adding, the body. */
  const loans = Router();
  loans.get('/', async (req, res) => {
    res.json(await service.listLoans(req.query.month));
  });
  loans.get('/:id', async (req, res) => {
    res.json(await service.getLoan(req.params.id, req.query.month));
  });
  loans.post('/', async (req, res) => {
    res.status(201).json(await service.createLoan(req.body, req.query.month ?? req.body?.month));
  });
  loans.put('/:id', async (req, res) => {
    res.json(await service.updateLoan(req.params.id, req.body, req.query.month ?? req.body?.month));
  });
  loans.delete('/:id', async (req, res) => {
    await service.deleteLoan(req.params.id);
    res.status(204).end();
  });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/expenses', expenses);
  app.use('/api/loans', loans);
  app.get('/api/overview', async (req, res) => {
    res.json(await service.getOverview(req.query.month));
  });
  app.get('/api/settings', async (_req, res) => {
    res.json(await service.getSettings());
  });
  app.put('/api/settings', async (req, res) => {
    res.json(await service.updateSettings(req.body));
  });
  app.delete('/api/data', async (_req, res) => {
    await service.clearAll();
    res.status(204).end();
  });
  app.use('/api', (_req, _res, next) => next(new ServiceError(404, 'Not found.')));

  // In production the built React app is served from here; in development Vite serves it.
  if (clientDir && existsSync(join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    app.get('/{*path}', (_req, res) => res.sendFile(join(clientDir, 'index.html')));
  }

  const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ServiceError) {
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
