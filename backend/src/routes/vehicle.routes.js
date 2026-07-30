const router = require('express').Router();
const ctrl = require('../controllers/vehicleController');
const { authenticate, authenticateAiService } = require('../middleware/auth');

router.get('/', authenticate, ctrl.list);
// Called by the AI service, not a logged-in user - guarded by the shared service key
router.post('/', authenticateAiService, ctrl.create);

module.exports = router;
