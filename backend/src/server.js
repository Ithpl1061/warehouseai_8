const http = require('http');
const app = require('./app');
const env = require('./config/env');
const logger = require('./utils/logger');
const { initSocket } = require('./sockets/socket');

const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  logger.info(`Warehouse AI backend listening on port ${env.port} [${env.nodeEnv}]`);
  logger.info(`AI service expected at ${env.aiServiceUrl}`);
});

process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled rejection: ${err.message}`);
});
