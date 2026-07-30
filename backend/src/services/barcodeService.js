// Thin wrapper kept for symmetry with the ai-service; actual scan persistence
// lives in inventoryService.processScanBatch (called from inventoryController.recordScans).
const inventoryService = require('./inventoryService');

module.exports = {
  recordBatch: inventoryService.processScanBatch,
};
