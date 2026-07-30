const axios = require('axios');
const prisma = require('../config/db');
const env = require('../config/env');
const logger = require('../utils/logger');

// Builds a CP Plus / Dahua-OEM style RTSP url for a given NVR + channel.
// CP Plus DVRs/NVRs sold in India are Dahua OEM, so they follow Dahua's URL scheme:
//   rtsp://user:pass@ip:554/cam/realmonitor?channel=<ch>&subtype=0
// If your specific model uses the Hikvision-style scheme instead, swap the template below to:
//   rtsp://user:pass@ip:554/Streaming/Channels/<ch>01
function buildRtspUrl(nvr, channelNo) {
  // encodeURIComponent escapes special characters (e.g. '@' in a password)
  // so they don't get misparsed as URL structure (userinfo/host separators).
  const user = encodeURIComponent(nvr.username);
  const pass = encodeURIComponent(nvr.password);
  return `rtsp://${user}:${pass}@${nvr.ipAddress}:${nvr.port}/cam/realmonitor?channel=${channelNo}&subtype=0`;
}

async function registerCamera({ nvrId, name, channelNo, location, zone, function: fn }) {
  const nvr = await prisma.nVR.findUnique({ where: { id: nvrId } });
  if (!nvr) throw Object.assign(new Error('NVR not found'), { statusCode: 404 });

  const rtspUrl = buildRtspUrl(nvr, channelNo);

  return prisma.camera.create({
    data: {
      name: name || `Camera-${String(channelNo).padStart(2, '0')}`,
      channelNo,
      rtspUrl,
      location,
      zone,
      function: fn || 'GENERAL',
      nvrId,
    },
  });
}

async function bulkRegisterChannels(nvrId, totalChannels, functionMap = {}) {
  const nvr = await prisma.nVR.findUnique({ where: { id: nvrId } });
  if (!nvr) throw Object.assign(new Error('NVR not found'), { statusCode: 404 });

  const results = [];
  for (let ch = 1; ch <= totalChannels; ch++) {
    const rtspUrl = buildRtspUrl(nvr, ch);
    const camera = await prisma.camera.upsert({
      where: { nvrId_channelNo: { nvrId, channelNo: ch } },
      update: { rtspUrl },
      create: {
        name: `Camera-${String(ch).padStart(2, '0')}`,
        channelNo: ch,
        rtspUrl,
        function: functionMap[ch] || 'GENERAL',
        nvrId,
      },
    });
    results.push(camera);
  }
  return results;
}

// Asks the AI service (which owns the actual RTSP connections) for live stream health
async function pingAiService(cameraId) {
  try {
    const { data } = await axios.get(`${env.aiServiceUrl}/api/cameras/${cameraId}/status`, { timeout: 4000 });
    return data;
  } catch (err) {
    logger.warn(`AI service unreachable for camera ${cameraId}: ${err.message}`);
    return { cameraId, status: 'UNKNOWN', reason: 'ai-service unreachable' };
  }
}

// Asks the ai-service (which runs on the machine that actually owns the hardware) to
// scan its local OpenCV device indices for any attached webcam/USB camera. This is what
// powers "plug in any other camera and it gets detected" - the ai-service, not the
// backend, is what can see local /dev/video* devices, so we proxy the scan through it.
async function discoverLocalCameras() {
  try {
    const { data } = await axios.get(`${env.aiServiceUrl}/api/cameras/discover/local`, { timeout: 15000 });
    return data.devices || [];
  } catch (err) {
    logger.warn(`AI service unreachable while discovering local cameras: ${err.message}`);
    throw Object.assign(
      new Error('Could not reach the ai-service to scan for local cameras. Make sure it is running on the machine with the camera attached.'),
      { statusCode: 502 }
    );
  }
}

// Registers a laptop/USB camera (no NVR involved) and immediately asks the ai-service
// to start reading frames from it via the given OpenCV device index.
async function registerLocalCamera({ name, deviceIndex, location, zone, function: fn }) {
  if (deviceIndex === undefined || deviceIndex === null) {
    throw Object.assign(new Error('deviceIndex is required for a local camera'), { statusCode: 422 });
  }

  const camera = await prisma.camera.create({
    data: {
      name: name || `Local-Camera-${deviceIndex}`,
      source: 'LOCAL',
      deviceIndex,
      location,
      zone,
      function: fn || 'GENERAL',
    },
  });

  try {
    await axios.post(`${env.aiServiceUrl}/api/cameras/start`, {
      cameraId: camera.id,
      source: 'local',
      deviceIndex,
      function: camera.function,
    }, { timeout: 5000 });
  } catch (err) {
    logger.warn(`Registered local camera ${camera.id} but could not reach ai-service to start it yet: ${err.message}`);
  }

  return camera;
}

module.exports = {
  buildRtspUrl,
  registerCamera,
  bulkRegisterChannels,
  pingAiService,
  discoverLocalCameras,
  registerLocalCamera,
};
