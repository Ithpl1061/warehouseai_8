const { Server } = require('socket.io');
const logger = require('../utils/logger');

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: '*' },
  });

  io.on('connection', (socket) => {
    logger.info(`Dashboard client connected: ${socket.id}`);
    socket.on('disconnect', () => logger.info(`Dashboard client disconnected: ${socket.id}`));
  });

  return io;
}

function getIo() {
  return io;
}

module.exports = { initSocket, getIo };
