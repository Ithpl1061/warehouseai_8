// Webhook surface used exclusively by the ai-service to push OCR results into the backend.
const router = require('express').Router();
const { authenticateAiService } = require('../middleware/auth');
const ocrService = require('../services/ocrService');
const asyncHandler = require('../utils/asyncHandler');
const { ok, fail } = require('../utils/apiResponse');

router.post('/ocr', authenticateAiService, asyncHandler(async (req, res) => {
  const { cameraId, text, fieldType, imagePath, confidence } = req.body;
  if (!cameraId || !text) return fail(res, 'cameraId and text are required', 422);
  const reading = await ocrService.recordOcrReading({ cameraId, text, fieldType, imagePath, confidence });
  return ok(res, reading, 'OCR reading recorded', 201);
}));

module.exports = router;
