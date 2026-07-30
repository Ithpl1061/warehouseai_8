const router = require('express').Router();
const ctrl = require('../controllers/alertController');
const { authenticate, authenticateAiService } = require('../middleware/auth');

router.get('/', authenticate, ctrl.list);
router.put('/:id/resolve', authenticate, ctrl.resolve);

// Called by the AI service when it raises an intrusion/vehicle/yard/system event
router.post('/', authenticateAiService, ctrl.create);

module.exports = router;
