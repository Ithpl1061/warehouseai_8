const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { ok, fail } = require('../utils/apiResponse');
const { getIo } = require('../sockets/socket');

// Called by the AI service whenever it detects a vehicle entering/exiting a
// VEHICLE or YARD camera's view, with the plate number (if OCR could read one)
// and the captured frame that triggered it.
exports.create = asyncHandler(async (req, res) => {
  const { cameraId, event, plateNumber, imagePath, dockNumber } = req.body;
  if (!cameraId || !event) return fail(res, 'cameraId and event are required', 422);
  if (!['ENTRY', 'EXIT'].includes(event)) return fail(res, 'event must be ENTRY or EXIT', 422);

  const record = await prisma.vehicleEventLog.create({
    data: { cameraId, event, plateNumber, imagePath },
  });

  // If a dock number was supplied (yard cameras), also track it as a yard event
  if (dockNumber) {
    await prisma.yardEvent.create({
      data: { cameraId, dockNumber, plateNumber, status: event === 'ENTRY' ? 'DOCKED' : 'DEPARTED' },
    });
  }

  const io = getIo();
  if (io) io.emit('vehicle:event', record);

  return ok(res, record, 'Vehicle event recorded', 201);
});

exports.list = asyncHandler(async (req, res) => {
  const { cameraId, plateNumber, page = 1, limit = 50 } = req.query;
  const where = {
    ...(cameraId && { cameraId }),
    ...(plateNumber && { plateNumber: { contains: plateNumber, mode: 'insensitive' } }),
  };

  const [events, total] = await Promise.all([
    prisma.vehicleEventLog.findMany({
      where,
      include: { camera: { select: { name: true, location: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.vehicleEventLog.count({ where }),
  ]);

  return ok(res, { events, total, page: Number(page), limit: Number(limit) });
});
