const jwt = require('jsonwebtoken');
const env = require('../config/env');

// Verifies the JWT sent in the Authorization header (Bearer <token>)
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication token missing' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.user = payload; // { id, email, role }
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

// Restricts a route to specific roles, e.g. authorize('ADMIN', 'MANAGER')
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }
    next();
  };
}

// Simple shared-secret guard for the AI service -> backend webhook.
// The ai-service sends this key in the X-AI-Service-Key header instead of a user JWT.
function authenticateAiService(req, res, next) {
  const key = req.headers['x-ai-service-key'];
  if (!key || key !== (process.env.AI_SERVICE_KEY || 'internal-ai-service-key')) {
    return res.status(401).json({ success: false, message: 'Invalid AI service key' });
  }
  next();
}

module.exports = { authenticate, authorize, authenticateAiService };
