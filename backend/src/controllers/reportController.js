const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/apiResponse');

// High-level KPIs for the dashboard/analytics page
exports.summary = asyncHandler(async (req, res) => {
  const [totalCameras, onlineCameras, totalScansToday, openAlerts, lowStockRows] = await Promise.all([
    prisma.camera.count(),
    prisma.camera.count({ where: { status: 'ONLINE' } }),
    prisma.barcodeScan.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    prisma.alert.count({ where: { resolved: false } }),
    prisma.$queryRaw`SELECT COUNT(*)::int AS count FROM "Product" WHERE "quantity" <= "reorderAt"`,
  ]);
  const lowStock = lowStockRows?.[0]?.count || 0;

  return ok(res, { totalCameras, onlineCameras, totalScansToday, openAlerts, lowStock });
});

// Scan throughput grouped by hour for the last 24h - used for the "scans over time" chart
exports.scanThroughput = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const scans = await prisma.barcodeScan.findMany({
    where: { createdAt: { gte: since } },
    select: { createdAt: true },
  });

  const buckets = {};
  for (const s of scans) {
    const hour = new Date(s.createdAt).toISOString().slice(0, 13); // yyyy-mm-ddThh
    buckets[hour] = (buckets[hour] || 0) + 1;
  }

  const series = Object.entries(buckets)
    .sort(([a], [b]) => (a > b ? 1 : -1))
    .map(([hour, count]) => ({ hour, count }));

  return ok(res, series);
});

exports.alertsBreakdown = asyncHandler(async (req, res) => {
  const alerts = await prisma.alert.groupBy({ by: ['type'], _count: { _all: true } });
  return ok(res, alerts.map((a) => ({ type: a.type, count: a._count._all })));
});
