const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');
const alertService = require('../services/alertService');

exports.list = asyncHandler(async (req, res) => {
  const { resolved, type, page = 1, limit = 50 } = req.query;
  const where = {
    ...(resolved !== undefined && { resolved: resolved === 'true' }),
    ...(type && { type }),
  };

  const [alerts, total] = await Promise.all([
    prisma.alert.findMany({
      where,
      include: { camera: { select: { name: true, location: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.alert.count({ where }),
  ]);

  return ok(res, { alerts, total, page: Number(page), limit: Number(limit) });
});

exports.resolve = asyncHandler(async (req, res) => {
  const alert = await alertService.resolveAlert(req.params.id);
  return ok(res, alert, 'Alert resolved');
});

// Called by the AI service when it detects intrusion / vehicle / yard / system events
exports.create = asyncHandler(async (req, res) => {
  const alert = await alertService.createAlert(req.body);
  return ok(res, alert, 'Alert created', 201);
});
