const bcrypt = require('bcryptjs');
const User = require('../models/User');
const userRepository = require('../repositories/userRepository');
const {
  consumeValidRefreshToken,
  generateTokens,
  getRefreshTokenCookieOptions,
  purgeExpiredRefreshTokens,
  revokeTokens,
  signPasswordResetToken,
  verifyPasswordResetToken,
} = require('../services/tokenService');
const { sendPasswordResetEmail } = require('../services/emailService');
const {
  getAccessTokenClearCookieOptions,
  getAccessTokenCookieOptions,
  getRefreshTokenClearCookieOptions,
  jwtResetSecret,
  onlabUrl,
} = require('../config/appConfig');
const { createPasswordFingerprint } = require('../utils/tokenUtils');
const { toSafeUser } = require('../utils/userSerializers');

async function loginUser(req, res, next) {
  const { email, password } = req.body;

  try {
    const user = await userRepository.findByEmail(email);
    if (!user || !user.password) {
      return res.status(401).json({ message: 'Credenciais inválidas' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Credenciais inválidas' });
    }

    if (Number(user.active ?? 1) !== 1) {
      return res.status(403).json({
        code: 'ACCOUNT_INACTIVE',
        message: 'Esta conta foi desativada. Procure a administração do sistema.',
      });
    }

    if (user.approved !== 1) {
      return res.status(403).json({
        code: 'ACCOUNT_PENDING',
        message: 'Seu cadastro ainda aguarda aprovação da administração.',
      });
    }

    await purgeExpiredRefreshTokens();
    const { accessToken, refreshToken } = await generateTokens(user);

    res.cookie('access_token', accessToken, getAccessTokenCookieOptions());
    res.cookie('refresh_token', refreshToken, getRefreshTokenCookieOptions());

    return res.status(200).json({
      message: 'Login bem-sucedido!',
      user: toSafeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

async function refreshToken(req, res) {
  const providedRefreshToken = req.cookies?.refresh_token || req.body?.refreshToken;

  if (!providedRefreshToken) {
    return res.status(401).json({ message: 'Refresh token ausente' });
  }

  try {
    const dbToken = await consumeValidRefreshToken(providedRefreshToken);
    if (!dbToken) {
      return res.status(401).json({ message: 'Sessão expirada, faça login novamente' });
    }

    const user = await userRepository.findById(dbToken.user_id);
    if (!user || user.approved !== 1 || Number(user.active ?? 1) !== 1) {
      return res.status(401).json({ message: 'Usuário não autorizado' });
    }

    await purgeExpiredRefreshTokens();
    const newTokens = await generateTokens(user);

    res.cookie('access_token', newTokens.accessToken, getAccessTokenCookieOptions());
    res.cookie('refresh_token', newTokens.refreshToken, getRefreshTokenCookieOptions());

    return res.status(200).json({
      message: 'Sessão renovada com sucesso',
      user: toSafeUser(user),
    });
  } catch {
    return res.status(401).json({ message: 'Sessão expirada, faça login novamente' });
  }
}

async function register(req, res, next) {
  const { name, email, password } = req.body;

  try {
    const existing = await userRepository.findByEmail(email);
    if (existing) {
      return res.status(400).json({ message: 'Usuário já existe' });
    }

    const passwordHash = await User.hashPassword(password);
    await userRepository.create({
      name,
      email,
      passwordHash,
      role: 'teacher',
      approved: 0,
    });

    return res.status(201).json({ message: 'Usuário registrado com sucesso' });
  } catch (err) {
    return next(err);
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const user = await userRepository.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Usuário não encontrado' });
    }

    return res.json(toSafeUser(user));
  } catch (err) {
    return next(err);
  }
}

async function forgotPassword(req, res, next) {
  const { email } = req.body;
  const genericMessage = 'Se o e-mail estiver cadastrado, enviaremos um link de redefinição.';

  try {
    const user = await userRepository.findByEmail(email);
    if (!user || Number(user.active ?? 1) !== 1) {
      return res.status(200).json({ message: genericMessage });
    }

    const resetToken = signPasswordResetToken(user);
    const resetLink = `${onlabUrl}/reset-password?token=${resetToken}`;

    await sendPasswordResetEmail({ to: email, resetLink });

    return res.status(200).json({ message: genericMessage });
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res) {
  const { token, newPassword } = req.body;

  try {
    const decoded = verifyPasswordResetToken(token);
    if (decoded.type !== 'password_reset') {
      return res.status(400).json({ message: 'Token inválido.' });
    }

    const user = await userRepository.findById(decoded.id);
    if (!user || Number(user.active ?? 1) !== 1) {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }

    const expectedFingerprint = createPasswordFingerprint(user.password, jwtResetSecret);
    if (!decoded.pwd || decoded.pwd !== expectedFingerprint) {
      return res.status(400).json({
        message: 'O link de redefinição já foi utilizado ou é inválido.',
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await userRepository.updatePassword(user.id, hashedPassword);

    await revokeTokens(user.id);
    res.clearCookie('access_token', getAccessTokenClearCookieOptions());
    res.clearCookie('refresh_token', getRefreshTokenClearCookieOptions());

    return res.status(200).json({ message: 'Senha redefinida com sucesso.' });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(400).json({ message: 'O link de redefinição expirou.' });
    }

    return res.status(400).json({ message: 'Token inválido.' });
  }
}

async function logout(req, res, next) {
  try {
    const providedRefreshToken = req.cookies?.refresh_token || req.body?.refreshToken;
    if (providedRefreshToken) {
      await consumeValidRefreshToken(providedRefreshToken);
    } else {
      await revokeTokens(req.user.id);
    }
    res.clearCookie('access_token', getAccessTokenClearCookieOptions());
    res.clearCookie('refresh_token', getRefreshTokenClearCookieOptions());

    return res.status(200).json({ message: 'Logout realizado com sucesso' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  forgotPassword,
  getCurrentUser,
  loginUser,
  logout,
  refreshToken,
  register,
  resetPassword,
};
