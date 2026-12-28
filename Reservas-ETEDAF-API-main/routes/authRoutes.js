const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const {
  loginLimiter,
  passwordResetLimiter,
  registerLimiter,
} = require('../middleware/rateLimiters');
const { validate } = require('../middleware/validate');
const {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} = require('../validators/schemas');
const {
  loginUser,
  register,
  forgotPassword,
  resetPassword,
  refreshToken,
  logout,
  getCurrentUser,
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', registerLimiter, validate(registerSchema), register);
router.post('/login', loginLimiter, validate(loginSchema), loginUser);
router.post(
  '/forgot-password',
  passwordResetLimiter,
  validate(forgotPasswordSchema),
  forgotPassword
);
router.post('/reset-password', passwordResetLimiter, validate(resetPasswordSchema), resetPassword);
router.post('/refresh-token', refreshToken);
router.post('/logout', authenticate, logout);

router.get('/me', authenticate, getCurrentUser);
router.get('/profile', authenticate, (req, res) => {
  res.json({ message: 'Acesso autorizado!', user: req.user });
});

module.exports = router;
