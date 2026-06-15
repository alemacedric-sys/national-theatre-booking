const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { User } = require('../models');

// GET /api/users (admin only)
async function listUsers(req, res) {
  try {
    const users = await User.findAll({
      attributes: ['id', 'name', 'email', 'role', 'created_at'],
      order: [['created_at', 'DESC']],
    });
    return res.json({ users });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch users.', details: err.message });
  }
}

// POST /api/users (admin only) - create staff accounts
const createUserValidation = [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters.'),
  body('email').isEmail().withMessage('A valid email is required.').normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
  body('role').isIn(['admin', 'manager', 'customer']).withMessage('Invalid role.'),
];

async function createUser(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { name, email, password, role } = req.body;

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password_hash, role });

    return res.status(201).json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create user.', details: err.message });
  }
}

// PATCH /api/users/:id/role (admin only)
const updateRoleValidation = [
  body('role').isIn(['admin', 'manager', 'customer']).withMessage('Invalid role.'),
];

async function updateUserRole(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    if (user.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot change your own role.' });
    }

    user.role = req.body.role;
    await user.save();

    return res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update user role.', details: err.message });
  }
}

// DELETE /api/users/:id (admin only)
async function deleteUser(req, res) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    if (user.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }

    await user.destroy();
    return res.json({ message: 'User deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete user.', details: err.message });
  }
}

module.exports = {
  listUsers,
  createUser,
  updateUserRole,
  deleteUser,
  createUserValidation,
  updateRoleValidation,
};
