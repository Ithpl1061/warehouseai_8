/**
 * One-off cleanup: finds every BarcodeScan / OcrReading / Alert / VehicleEventLog row
 * whose imagePath (or zoomImagePath) points at a file that no longer actually exists
 * in the uploads folder - e.g. records left over from before the shared-uploads
 * bind-mount fix - and clears just that broken reference so the dashboard shows
 * "no image" instead of a failed request. The row itself (barcode value, text,
 * timestamp, etc.) is never touched or deleted.
 *
 * Safe to re-run any time; it only ever nulls out paths, never removes rows.
 *
 * Usage (from inside the backend container, so it sees the same uploads folder
 * the app does):
 *   docker compose exec backend node scripts/clean-stale-image-refs.js
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/db');

const UPLOAD_DIR = process.env.UPLOAD_PATH || path.join(__dirname, '../uploads');

function fileMissing(imagePath) {
  if (!imagePath) return false; // nothing to check
  return !fs.existsSync(path.join(UPLOAD_DIR, imagePath));
}

async function cleanModel(modelName, fields) {
  const rows = await prisma[modelName].findMany({
    select: { id: true, ...Object.fromEntries(fields.map((f) => [f, true])) },
  });

  let cleared = 0;
  for (const row of rows) {
    const data = {};
    for (const field of fields) {
      if (fileMissing(row[field])) data[field] = null;
    }
    if (Object.keys(data).length > 0) {
      await prisma[modelName].update({ where: { id: row.id }, data });
      cleared++;
    }
  }
  console.log(`${modelName}: checked ${rows.length}, cleared stale refs on ${cleared}`);
}

async function main() {
  console.log(`Checking against uploads folder: ${UPLOAD_DIR}`);
  await cleanModel('barcodeScan', ['imagePath', 'zoomImagePath']);
  await cleanModel('ocrReading', ['imagePath']);
  await cleanModel('alert', ['imagePath']);
  await cleanModel('vehicleEventLog', ['imagePath']);
  console.log('Done.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
