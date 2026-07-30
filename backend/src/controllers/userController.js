const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { ok, fail } = require('../utils/apiResponse');

exports.list = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return ok(res, users);
});

exports.getById = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
  });
  if (!user) return fail(res, 'User not found', 404);
  return ok(res, user);
});

exports.update = asyncHandler(async (req, res) => {
  const { name, role, isActive, password } = req.body;
  const data = { name, role, isActive };
  if (password) data.password = await bcrypt.hash(password, 10);

  const user = await prisma.user.update({ where: { id: req.params.id }, data });
  return ok(res, { id: user.id, name: user.name, email: user.email, role: user.role }, 'User updated');
});

exports.remove = asyncHandler(async (req, res) => {
  await prisma.user.delete({ where: { id: req.params.id } });
  return ok(res, null, 'User deleted');
});
