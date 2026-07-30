const router = require('express').Router();
const ctrl = require('../controllers/cameraController');
const { authenticate, authorize, authenticateAiService } = require('../middleware/auth');

// Used by the ai-service at startup to fetch the full camera registry (NVR channels + roles)
router.get('/', (req, res, next) => {
  const hasAiKey = !!req.headers['x-ai-service-key'];
  return hasAiKey ? authenticateAiService(req, res, next) : authenticate(req, res, next);
}, ctrl.list);
// NOTE: these two must stay above the /:id routes below, otherwise Express would
// try to match "discover"/"local" as a camera id.
router.get('/discover/local', authenticate, ctrl.discoverLocal);
router.post('/local', authenticate, authorize('ADMIN', 'MANAGER'), ctrl.createLocal);

router.get('/:id', authenticate, ctrl.getById);
router.get('/:id/status', authenticate, ctrl.checkStatus);
router.put('/:id/status', authenticateAiService, ctrl.reportStatus);
router.post('/', authenticate, authorize('ADMIN', 'MANAGER'), ctrl.create);
// Bulk-generate all NVR channels (e.g. your 20+ CP Plus channels) in one call
router.post('/bulk-register', authenticate, authorize('ADMIN', 'MANAGER'), ctrl.bulkRegisterFromNvr);
router.put('/:id', authenticate, authorize('ADMIN', 'MANAGER'), ctrl.update);
router.delete('/:id', authenticate, authorize('ADMIN'), ctrl.remove);

module.exports = router;
