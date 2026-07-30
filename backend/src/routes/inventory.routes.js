const router = require('express').Router();
const ctrl = require('../controllers/inventoryController');
const { authenticate, authenticateAiService } = require('../middleware/auth');

router.get('/products', authenticate, ctrl.listProducts);
router.post('/products', authenticate, ctrl.createProduct);
router.put('/products/:id', authenticate, ctrl.updateProduct);
router.get('/scans', authenticate, ctrl.listScans);

// Called by the AI service (not a logged-in user), guarded by a shared service key instead of a JWT
router.post('/scans', authenticateAiService, ctrl.recordScans);

module.exports = router;
