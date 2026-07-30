const prisma = require('../config/db');
const { getIo } = require('../sockets/socket');
const logger = require('../utils/logger');

// Creates an alert (intrusion, vehicle, yard, system) and pushes it to connected dashboards in real time.
async function createAlert({ type, severity = 'MEDIUM', message, cameraId, imagePath, zone }) {
  const alert = await prisma.alert.create({
    data: { type, severity, message, cameraId, imagePath, zone },
    include: { camera: { select: { name: true, location: true } } },
  });

  logger.info(`[ALERT] ${type} (${severity}) - ${message}`);

  const io = getIo();
  if (io) io.emit('alert:new', alert);

  return alert;
}

async function resolveAlert(id) {
  return prisma.alert.update({
    where: { id },
    data: { resolved: true, resolvedAt: new Date() },
  });
}

module.exports = { createAlert, resolveAlert };
