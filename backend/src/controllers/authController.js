const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { ok, fail } = require('../utils/apiResponse');

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) return fail(res, 'name, email and password are required', 422);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return fail(res, 'A user with this email already exists', 409);

  const hashed = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, password: hashed, role: role || 'OPERATOR' },
  });

  return ok(res, { id: user.id, name: user.name, email: user.email, role: user.role }, 'User registered', 201);
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return fail(res, 'email and password are required', 422);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return fail(res, 'Invalid credentials', 401);

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return fail(res, 'Invalid credentials', 401);

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  return ok(res, {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }, 'Login successful');
});

exports.me = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return fail(res, 'User not found', 404);
  return ok(res, { id: user.id, name: user.name, email: user.email, role: user.role });
});
