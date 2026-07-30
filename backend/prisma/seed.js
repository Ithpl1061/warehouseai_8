const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  // --- Admin user ---
  // Falls back to a default if ADMIN_DEFAULT_PASSWORD isn't set, so setup isn't blocked
  // unnecessarily - this is just the initial dashboard login, not a real external secret
  // like the NVR password. Change it after first login regardless.
  const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'Warehouse@123';
  if (!process.env.ADMIN_DEFAULT_PASSWORD) {
    console.warn(
      'ADMIN_DEFAULT_PASSWORD not set - using default "Warehouse@123". '
      + 'Change this after first login, or set ADMIN_DEFAULT_PASSWORD in docker/.env.'
    );
  }
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: 'admin@warehouse.local' },
    update: {},
    create: {
      name: 'Warehouse Admin',
      email: 'admin@warehouse.local',
      password: passwordHash,
      role: 'ADMIN',
    },
  });

  // --- NVR (your CP Plus DVR/NVR) ---
  // Unlike the admin password above, these have NO fallback - they're your real camera
  // credentials and must be set explicitly in docker/.env (git-ignored), never in source.
  const nvrIp = process.env.CPPLUS_NVR_IP;
  const nvrUsername = process.env.CPPLUS_USERNAME;
  const nvrPassword = process.env.CPPLUS_PASSWORD;
  if (!nvrIp || !nvrUsername || !nvrPassword) {
    throw new Error(
      'CPPLUS_NVR_IP, CPPLUS_USERNAME, and CPPLUS_PASSWORD must all be set '
      + '(docker/.env, copy from .env.example) before running the seed script.'
    );
  }

  const nvr = await prisma.nVR.upsert({
    where: { id: 'cpplus-main-nvr' },
    update: {},
    create: {
      id: 'cpplus-main-nvr',
      name: 'CP Plus Main NVR',
      ipAddress: nvrIp,
      username: nvrUsername,
      password: nvrPassword,
      port: 554,
    },
  });

  // --- Register 20 channels with sensible default roles ---
  // Adjust `function` per camera to match its physical placement once installed.
  const functionMap = {
    1: 'BARCODE_SCAN', 2: 'BARCODE_SCAN', 3: 'BARCODE_SCAN', 4: 'BARCODE_SCAN',
    5: 'BARCODE_SCAN', 6: 'BARCODE_SCAN',
    7: 'INTRUSION', 8: 'INTRUSION', 9: 'INTRUSION',
    10: 'VEHICLE', 11: 'VEHICLE',
    12: 'YARD', 13: 'YARD',
    14: 'OCR', 15: 'OCR',
    16: 'TIME_MOTION', 17: 'TIME_MOTION', 18: 'TIME_MOTION',
    19: 'GENERAL', 20: 'GENERAL',
  };

  const totalChannels = Number(process.env.CPPLUS_NVR_CHANNELS || 20);

  for (let ch = 1; ch <= totalChannels; ch++) {
    // CP Plus (Dahua OEM) RTSP pattern. Switch to Hikvision pattern in nvr_client.py config if needed.
    // encodeURIComponent escapes special characters (e.g. '@' in a password)
    // so they don't get misparsed as URL structure.
    const rtspUrl = `rtsp://${encodeURIComponent(nvr.username)}:${encodeURIComponent(nvr.password)}@${nvr.ipAddress}:${nvr.port}/cam/realmonitor?channel=${ch}&subtype=0`;

    await prisma.camera.upsert({
      where: { nvrId_channelNo: { nvrId: nvr.id, channelNo: ch } },
      update: {},
      create: {
        name: `Camera-${String(ch).padStart(2, '0')}`,
        channelNo: ch,
        rtspUrl,
        function: functionMap[ch] || 'GENERAL',
        nvrId: nvr.id,
      },
    });
  }

  // --- Sample products ---
  const products = [
    { sku: 'SKU-1001', name: 'Steel Bracket 10mm', barcode: '8901234500011', quantity: 500 },
    { sku: 'SKU-1002', name: 'Cardboard Box - Large', barcode: '8901234500028', quantity: 1200 },
    { sku: 'SKU-1003', name: 'Wrapped Pallet - Type A', barcode: '8901234500035', quantity: 80 },
  ];

  for (const p of products) {
    await prisma.product.upsert({ where: { sku: p.sku }, update: {}, create: p });
  }

  console.log(`Seeded 1 admin user, 1 NVR, ${totalChannels} cameras, ${products.length} products.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
