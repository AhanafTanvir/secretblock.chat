import { createServer, type Server as HttpServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { AccountService } from './accounts/types';
import type { AppConfig } from './config';
import { registerHandlers, type ChatServices } from './sockets/registerHandlers';
import type { ChatServer } from './types';

export interface ChatApp {
  httpServer: HttpServer;
  io: ChatServer;
  services: ChatServices;
  close: () => Promise<void>;
}

/** Without `accounts`, sign-in is off and everyone is a guest. */
export function createChatApp(config: AppConfig, accounts: AccountService | null = null): ChatApp {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.clientOrigins }));

  const httpServer = createServer(app);
  const io: ChatServer = new Server(httpServer, {
    cors: { origin: config.clientOrigins, methods: ['GET', 'POST'] },
    // CORS does not apply to WebSocket upgrades, so check the origin here too.
    allowRequest: (req, callback) => {
      const { origin } = req.headers;
      callback(null, origin === undefined || config.clientOrigins.includes(origin));
    },
    // Detect dropped phones within ~18s so partners are not left with a ghost.
    pingInterval: 10_000,
    pingTimeout: 8_000,
    maxHttpBufferSize: 16 * 1024,
    serveClient: false,
  });

  const services = registerHandlers(io, config, accounts);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', ...services.matchmaking.stats });
  });

  return {
    httpServer,
    io,
    services,
    close: async () => {
      await io.close();
      services.dispose();
    },
  };
}
