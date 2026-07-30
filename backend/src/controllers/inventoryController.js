const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { ok, fail } = require('../utils/apiResponse');
const inventoryService = require('../services/inventoryService');

exports.listProducts = asyncHandler(async (req, res) => {
  const products = await prisma.product.findMany({ orderBy: { name: 'asc' } });
  return ok(res, products);
});

exports.createProduct = asyncHandler(async (req, res) => {
  const product = await prisma.product.create({ data: req.body });
  return ok(res, product, 'Product created', 201);
});

exports.updateProduct = asyncHandler(async (req, res) => {
  const product = await prisma.product.update({ where: { id: req.params.id }, data: req.body });
  return ok(res, product, 'Product updated');
});

exports.listScans = asyncHandler(async (req, res) => {
  const { cameraId, barcode, from, to, page = 1, limit = 50 } = req.query;
  const where = {
    ...(cameraId && { cameraId }),
    ...(barcode && { barcode }),
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  };

  const [scans, total] = await Promise.all([
    prisma.barcodeScan.findMany({
      where,
      include: { product: true, camera: { select: { name: true, location: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.barcodeScan.count({ where }),
  ]);

  return ok(res, { scans, total, page: Number(page), limit: Number(limit) });
});

// Called by the AI service whenever it decodes one or more barcodes from a camera frame.
// Supports multi-barcode payloads so a single camera snapshot covering several boxes
// on a pallet/conveyor is processed in one request.
exports.recordScans = asyncHandler(async (req, res) => {
  const { cameraId, direction, detections, imagePath } = req.body;
  if (!cameraId || !Array.isArray(detections) || detections.length === 0) {
    return fail(res, 'cameraId and a non-empty detections[] array are required', 422);
  }

  const result = await inventoryService.processScanBatch({ cameraId, direction, detections, imagePath });
  return ok(res, result, `${result.created.length} scan(s) recorded`, 201);
});
