const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');

const requestLogger = require('./middleware/logger');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const cameraRoutes = require('./routes/camera.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const reportRoutes = require('./routes/report.routes');
const alertRoutes = require('./routes/alert.routes');
const visionRoutes = require('./routes/vision.routes');
const vehicleRoutes = require('./routes/vehicle.routes');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// Shared with the ai-service container via a Docker volume, so images it captures
// (barcode scans, vehicle plates, intrusion snapshots) are servable here.
app.use('/uploads', express.static(process.env.UPLOAD_PATH || path.join(__dirname, '../uploads')));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'warehouse-ai-backend' }));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/cameras', cameraRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/vision', visionRoutes);
app.use('/api/vehicles', vehicleRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
