require('dotenv').config();

module.exports = {
  port: process.env.PORT || 5001,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'change_me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  databaseUrl: process.env.DATABASE_URL,
  aiServiceUrl: process.env.AI_SERVICE || 'http://localhost:8000',
  uploadPath: process.env.UPLOAD_PATH || 'uploads',
  nvr: {
    ip: process.env.CPPLUS_NVR_IP || '10.10.52.20',
    username: process.env.CPPLUS_USERNAME || 'admin',
    password: process.env.CPPLUS_PASSWORD || '',
    port: Number(process.env.CPPLUS_NVR_PORT || 554),
    channels: Number(process.env.CPPLUS_NVR_CHANNELS || 20),
  },
};
