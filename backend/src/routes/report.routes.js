const router = require('express').Router();
const ctrl = require('../controllers/reportController');
const { authenticate } = require('../middleware/auth');

router.get('/summary', authenticate, ctrl.summary);
router.get('/scan-throughput', authenticate, ctrl.scanThroughput);
router.get('/alerts-breakdown', authenticate, ctrl.alertsBreakdown);

module.exports = router;
