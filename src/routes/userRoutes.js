const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));

router.get('/', userController.listUsers);
router.post('/', userController.createUserValidation, userController.createUser);
router.patch('/:id/role', userController.updateRoleValidation, userController.updateUserRole);
router.delete('/:id', userController.deleteUser);

module.exports = router;
