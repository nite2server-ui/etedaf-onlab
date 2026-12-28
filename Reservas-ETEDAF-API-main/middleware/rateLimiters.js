const { ipKeyGenerator, rateLimit } = require('express-rate-limit');

function shouldSkipRateLimit() {
  return process.env.NODE_ENV === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== 'true';
}

function loginKeyGenerator(req) {
  const ip = ipKeyGenerator(req.ip || '0.0.0.0');
  const email =
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'anonymous';
  return `${ip}:${email}`;
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: loginKeyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  message: {
    code: 'RATE_LIMITED',
    message: 'Muitas tentativas inválidas de login. Aguarde alguns minutos e tente novamente.',
    error: 'Muitas tentativas inválidas de login. Aguarde alguns minutos e tente novamente.',
  },
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  message: {
    code: 'RATE_LIMITED',
    message: 'Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.',
    error: 'Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.',
  },
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  message: {
    code: 'RATE_LIMITED',
    message: 'Muitas solicitações de recuperação de senha. Tente novamente mais tarde.',
    error: 'Muitas solicitações de recuperação de senha. Tente novamente mais tarde.',
  },
});

module.exports = {
  authLimiter: loginLimiter,
  loginLimiter,
  passwordResetLimiter,
  registerLimiter,
};
