import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp } from './app';
import { openDb } from './db';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 3001);
const dbPath = process.env.DB_PATH ?? join(root, 'data', 'expenses.db');
// Single-user app with no login: listen on this machine only unless HOST says otherwise.
const host = process.env.HOST ?? '127.0.0.1';

const db = await openDb(dbPath);
const app = createApp(db, { clientDir: join(root, '..', 'client', 'dist') });

const server = app.listen(port, host, () => {
  console.log(`Expense tracker API on http://${host}:${port} (database: ${dbPath})`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
