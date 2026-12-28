const jwt = require('jsonwebtoken');
const db = require('../config/dbTurso');
const {
  getAccessTokenCookieOptions,
  getRefreshTokenExpiryDate,
  jwtExpiresIn,
  jwtResetSecret,
  jwtSecret,
  refreshTokenTtlMs,
  resetTokenExpiresIn,
} = require('../config/appConfig');
const {
  createPasswordFingerprint,
  generateRefreshToken,
  hashRefreshToken,
} = require('../utils/tokenUtils');

function getRefreshTokenCookieOptions() {
  return {
    ...getAccessTokenCookieOptions(),
    maxAge: refreshTokenTtlMs,
  };
}

function signAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      pwd: createPasswordFingerprint(user.password, jwtSecret),
    },
    jwtSecret,
    { expiresIn: jwtExpiresIn }
  );
}

function signPasswordResetToken(user) {
  return jwt.sign(
    {
      id: user.id,
      type: 'password_reset',
      pwd: createPasswordFingerprint(user.password, jwtResetSecret),
    },
    jwtResetSecret,
    { expiresIn: resetTokenExpiresIn }
  );
}

function verifyPasswordResetToken(token) {
  return jwt.verify(token, jwtResetSecret);
}

async function purgeExpiredRefreshTokens() {
  try {
    await db.execute({
      sql: "DELETE FROM refresh_tokens WHERE expires_at <= datetime('now')",
      args: [],
    });
  } catch {
    // Non-blocking cleanup
  }
}

async function revokeTokens(userId) {
  await db.execute({
    sql: 'DELETE FROM refresh_tokens WHERE user_id = ?',
    args: [userId],
  });
}

function toSqlUtcTimestamp(date) {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

async function generateTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const expiresAt = toSqlUtcTimestamp(getRefreshTokenExpiryDate());

  await db.execute({
    sql: 'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
    args: [user.id, refreshTokenHash, expiresAt],
  });

  return { accessToken, refreshToken };
}

async function consumeValidRefreshToken(providedRefreshToken) {
  const tokenHash = hashRefreshToken(providedRefreshToken);
  const tokenResult = await db.execute({
    sql: `
      DELETE FROM refresh_tokens
      WHERE token = ? AND replace(substr(expires_at, 1, 19), 'T', ' ') > datetime('now')
      RETURNING id, user_id
    `,
    args: [tokenHash],
  });

  return tokenResult.rows[0] || null;
}

module.exports = {
  consumeValidRefreshToken,
  generateTokens,
  getRefreshTokenCookieOptions,
  purgeExpiredRefreshTokens,
  revokeTokens,
  signPasswordResetToken,
  verifyPasswordResetToken,
};
