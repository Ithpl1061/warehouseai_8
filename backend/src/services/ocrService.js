const prisma = require('../config/db');
const { getIo } = require('../sockets/socket');

// Persists OCR text captured by the AI service (labels, invoice numbers, plates, etc.)
async function recordOcrReading({ cameraId, text, fieldType, imagePath, confidence }) {
  const reading = await prisma.ocrReading.create({
    data: { cameraId, text, fieldType, imagePath, confidence },
  });

  const io = getIo();
  if (io) io.emit('ocr:new', reading);

  return reading;
}

module.exports = { recordOcrReading };
