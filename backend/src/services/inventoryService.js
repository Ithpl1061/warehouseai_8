const prisma = require('../config/db');
const { getIo } = require('../sockets/socket');
const logger = require('../utils/logger');

// Processes a batch of barcodes decoded from a single frame (multi-item scan).
// - Matches each barcode to a known Product
// - Creates a BarcodeScan row per detection
// - Adjusts stock quantity based on direction (inbound/outbound)
// - Emits a real-time socket event so the dashboard updates instantly
async function processScanBatch({ cameraId, direction = 'UNKNOWN', detections, imagePath }) {
  const camera = await prisma.camera.findUnique({ where: { id: cameraId } });
  if (!camera) throw Object.assign(new Error('Camera not found'), { statusCode: 404 });

  const created = [];

  for (const det of detections) {
    const { barcode, symbology, confidence, zoomImagePath } = det;
    if (!barcode) continue;

    const product = await prisma.product.findUnique({ where: { barcode } });

    const scan = await prisma.barcodeScan.create({
      data: {
        barcode,
        symbology,
        confidence,
        direction,
        imagePath,
        zoomImagePath,
        cameraId,
        productId: product ? product.id : null,
      },
    });

    if (product) {
      const delta = direction === 'OUTBOUND' ? -1 : direction === 'INBOUND' ? 1 : 0;
      if (delta !== 0) {
        await prisma.product.update({
          where: { id: product.id },
          data: { quantity: { increment: delta } },
        });
      }
    } else {
      logger.warn(`Scanned barcode ${barcode} has no matching product record`);
    }

    created.push(scan);
  }

  const io = getIo();
  if (io) io.emit('inventory:scan', { cameraId, direction, count: created.length, scans: created });

  return { created };
}

module.exports = { processScanBatch };