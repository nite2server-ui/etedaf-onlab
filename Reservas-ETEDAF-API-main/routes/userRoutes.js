const express = require('express');
const userController = require('../controllers/userController');
const { adminOnly, authenticate } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { changeRoleSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/pending', authenticate, adminOnly, userController.getPendingUsers);
router.put('/approve/:id', authenticate, adminOnly, userController.approveUser);
router.delete('/reject/:id', authenticate, adminOnly, userController.rejectUser);
router.get('/approved', authenticate, adminOnly, userController.getApprovedUsers);
router.put(
  '/change-role/:id',
  authenticate,
  adminOnly,
  validate(changeRoleSchema),
  userController.changeUserRole
);
router.put('/:id/deactivate', authenticate, adminOnly, userController.deactivateUser);
router.put('/:id/reactivate', authenticate, adminOnly, userController.reactivateUser);
router.post('/:id/anonymize', authenticate, adminOnly, userController.anonymizeUser);
router.get('/approved-teachers', authenticate, userController.getApprovedTeachers);

module.exports = router;
