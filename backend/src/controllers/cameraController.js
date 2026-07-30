const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { ok, fail } = require('../utils/apiResponse');
const cameraService = require('../services/cameraService');

exports.list = asyncHandler(async (req, res) => {
  const cameras = await prisma.camera.findMany({
    include: { nvr: { select: { name: true, ipAddress: true } } },
    orderBy: { channelNo: 'asc' },
  });
  return ok(res, cameras);
});

exports.getById = asyncHandler(async (req, res) => {
  const camera = await prisma.camera.findUnique({
    where: { id: req.params.id },
    include: { nvr: true },
  });
  if (!camera) return fail(res, 'Camera not found', 404);
  return ok(res, camera);
});

exports.create = asyncHandler(async (req, res) => {
  const camera = await cameraService.registerCamera(req.body);
  return ok(res, camera, 'Camera registered', 201);
});

exports.update = asyncHandler(async (req, res) => {
  const camera = await prisma.camera.update({ where: { id: req.params.id }, data: req.body });
  return ok(res, camera, 'Camera updated');
});

exports.remove = asyncHandler(async (req, res) => {
  await prisma.camera.delete({ where: { id: req.params.id } });
  return ok(res, null, 'Camera removed');
});

// Called by the AI service whenever a camera's live RTSP connection status changes,
// so the dashboard reflects real connectivity instead of a static default.
exports.reportStatus = asyncHandler(async (req, res) => {
  const { status } = req.body; // 'ONLINE' | 'OFFLINE' | 'ERROR'
  if (!['ONLINE', 'OFFLINE', 'ERROR'].includes(status)) {
    return fail(res, 'status must be ONLINE, OFFLINE, or ERROR', 422);
  }
  const camera = await prisma.camera.update({
    where: { id: req.params.id },
    data: { status },
  });
  const io = require('../sockets/socket').getIo();
  if (io) io.emit('camera:status', { cameraId: camera.id, status: camera.status });
  return ok(res, camera);
});

// GET /api/cameras/discover/local
// Scans the machine running the ai-service for any attached webcam/USB camera
// (laptop built-in cam, or anything plugged in over USB) and returns what it finds.
// Nothing is registered/saved by this call - it's a preview for the "Local Cameras" UI.
exports.discoverLocal = asyncHandler(async (req, res) => {
  const cameraService = require('../services/cameraService');
  const devices = await cameraService.discoverLocalCameras();
  return ok(res, devices, `${devices.length} local camera(s) detected`);
});

// POST /api/cameras/local
// Registers a laptop/USB camera the user picked from the discovery scan and starts it.
exports.createLocal = asyncHandler(async (req, res) => {
  const cameraService = require('../services/cameraService');
  const camera = await cameraService.registerLocalCamera(req.body);
  return ok(res, camera, 'Local camera registered and started', 201);
});

exports.bulkRegisterFromNvr = asyncHandler(async (req, res) => {
  const { nvrId, totalChannels, functionMap } = req.body;
  const cameras = await cameraService.bulkRegisterChannels(nvrId, totalChannels, functionMap || {});
  return ok(res, cameras, `${cameras.length} camera channels registered`, 201);
});

// Proxied live status ping - asks the ai-service whether it can currently read frames from this camera
exports.checkStatus = asyncHandler(async (req, res) => {
  const status = await cameraService.pingAiService(req.params.id);
  return ok(res, status);
});
