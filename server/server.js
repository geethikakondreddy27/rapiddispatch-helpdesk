require('dotenv').config({ quiet: true });

const http = require('http');
const { Server } = require('socket.io');

const app = require('./app');
const TicketLockService = require('./services/ticketLockService');
const registerHelpdeskSocket = require('./sockets/helpdeskSocket');

const DEFAULT_PORT = 5000;

const createServer = () => {
  const httpServer = http.createServer(app);

  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL,
      methods: ['GET', 'POST']
    }
  });

  const ticketLockService = new TicketLockService();

  registerHelpdeskSocket(io, ticketLockService);

  return {
    httpServer,
    io,
    ticketLockService
  };
};

const startServer = () => {
  const { httpServer } = createServer();
  const port = Number(process.env.PORT) || DEFAULT_PORT;

  const shutdown = (signal) => {
    console.log(`${signal} received. Shutting down server...`);

    httpServer.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(
      `RapidDispatch Helpdesk server running on port ${port}`
    );
  });
};

if (require.main === module) {
  startServer();
}

module.exports = {
  createServer,
  startServer
};