import { createFirebaseAccounts } from './accounts/firebase';
import { loadConfig } from './config';
import { createChatApp } from './createServer';

const config = loadConfig();
const accounts = createFirebaseAccounts(config);
const app = createChatApp(config, accounts);

app.httpServer.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE' ? `Port ${config.port} is already in use.` : error,
  );
  process.exit(1);
});

app.httpServer.listen(config.port, () => {
  console.log(`SecretBlock server listening on http://localhost:${config.port}`);
  console.log(`Allowed origins: ${config.clientOrigins.join(', ')}`);
  console.log(
    accounts
      ? 'Sign-in and friends: on'
      : 'Sign-in and friends: off, guests only (set FIREBASE_SERVICE_ACCOUNT to enable)',
  );
});

let closing = false;
function shutdown(): void {
  if (closing) return;
  closing = true;
  // Never let a stuck connection hold the process open.
  setTimeout(() => process.exit(1), 5000).unref();
  void app.close().then(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
