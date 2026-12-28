const CAPACITOR_ORIGINS = ['https://localhost', 'capacitor://localhost'];

const DEV_LOCAL_ORIGINS = [
  'http://localhost',
  'http://localhost:8100',
  'http://localhost:4200',
  'http://localhost:3000',
  'https://localhost:8100',
  'https://localhost:4200',
  'https://localhost:3000',
  'http://127.0.0.1:8100',
  'http://127.0.0.1:4200',
  'http://127.0.0.1:3000',
];

const isProduction = process.env.NODE_ENV === 'production';
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:8100';
const frontendOrigin = normalizeOrigin(frontendUrl);
const rawAllowedOrigins = process.env.ALLOWED_ORIGINS || '';
const frontendAppPath = normalizeBasePath(process.env.FRONTEND_APP_PATH ?? '/onlab');
const onlabUrl = `${frontendOrigin}${frontendAppPath}`;
const jwtSecret = process.env.JWT_SECRET;
const jwtResetSecret = process.env.JWT_RESET_SECRET || jwtSecret;
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '15m';
const resetTokenExpiresIn = process.env.RESET_TOKEN_EXPIRES_IN || '1h';
const refreshTokenExpiresIn = process.env.REFRESH_TOKEN_EXPIRES_IN || '15d';
const refreshTokenTtlMs = durationToMs(refreshTokenExpiresIn, 15 * 24 * 60 * 60 * 1000);
const androidMinimumSupportedVersion = process.env.ANDROID_MINIMUM_SUPPORTED_VERSION || '2.2';
const androidLatestVersion = process.env.ANDROID_LATEST_VERSION || androidMinimumSupportedVersion;
const androidStoreUrl =
  process.env.ANDROID_STORE_URL ||
  'https://play.google.com/store/apps/details?id=br.com.etedaf.reservas';
const androidUpdateMessage =
  process.env.ANDROID_UPDATE_MESSAGE ||
  'Uma nova versão do aplicativo está disponível. Atualize para continuar usando o sistema.';

function normalizeOrigin(url) {
  if (!url || typeof url !== 'string') {
    return '';
  }

  const trimmed = url.trim();
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

function normalizeBasePath(value) {
  if (!value || typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') {
    return '';
  }

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function durationToMs(duration, fallbackMs) {
  if (!duration || typeof duration !== 'string') {
    return fallbackMs;
  }

  const match = duration.trim().match(/^(\d+)(ms|s|m|h|d)$/i);
  if (!match) {
    return fallbackMs;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * multipliers[unit];
}

function parseAllowedOrigins(raw, primaryOrigin) {
  const origins = [];
  const normalizedPrimary = normalizeOrigin(primaryOrigin);

  if (normalizedPrimary) {
    origins.push(normalizedPrimary);
    try {
      const parsed = new URL(normalizedPrimary);
      if (parsed.hostname.startsWith('www.')) {
        origins.push(
          `${parsed.protocol}//${parsed.hostname.slice(4)}${parsed.port ? `:${parsed.port}` : ''}`
        );
      }
    } catch {
      // Ignore invalid primary origin URLs
    }
  }

  if (raw && typeof raw === 'string') {
    for (const entry of raw.split(',')) {
      const normalized = normalizeOrigin(entry);
      if (normalized) {
        origins.push(normalized);
      }
    }
  }

  return [...new Set(origins)];
}

function getAllowedOrigins() {
  const localOrigins = isProduction
    ? CAPACITOR_ORIGINS
    : [...CAPACITOR_ORIGINS, ...DEV_LOCAL_ORIGINS];
  return [...new Set([...parseAllowedOrigins(rawAllowedOrigins, frontendOrigin), ...localOrigins])];
}

function validateStartupConfig() {
  if (!isProduction) {
    return;
  }

  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET ausente ou muito curto em produção (mínimo 32 caracteres).');
  }

  if (!process.env.JWT_RESET_SECRET || process.env.JWT_RESET_SECRET.length < 32) {
    throw new Error('JWT_RESET_SECRET ausente ou muito curto em produção (mínimo 32 caracteres).');
  }

  if (process.env.JWT_RESET_SECRET === jwtSecret) {
    throw new Error('JWT_RESET_SECRET deve ser diferente de JWT_SECRET em produção.');
  }
}

function normalizeVersion(version) {
  if (!version || typeof version !== 'string') {
    return [];
  }

  return version
    .split('.')
    .map((segment) => Number.parseInt(segment, 10))
    .filter((segment) => Number.isFinite(segment));
}

function compareVersions(currentVersion, targetVersion) {
  const left = normalizeVersion(currentVersion);
  const right = normalizeVersion(targetVersion);
  const length = Math.max(left.length, right.length);

  for (let index = 0; index < length; index += 1) {
    const current = left[index] || 0;
    const target = right[index] || 0;

    if (current > target) {
      return 1;
    }

    if (current < target) {
      return -1;
    }
  }

  return 0;
}

function getAndroidAppPolicy(currentVersion) {
  const hasCurrentVersion = typeof currentVersion === 'string' && currentVersion.trim().length > 0;
  const updateRequired = hasCurrentVersion
    ? compareVersions(currentVersion, androidMinimumSupportedVersion) < 0
    : false;
  const updateAvailable = hasCurrentVersion
    ? compareVersions(currentVersion, androidLatestVersion) < 0
    : false;

  return {
    platform: 'android',
    currentVersion: currentVersion || null,
    minimumSupportedVersion: androidMinimumSupportedVersion,
    latestVersion: androidLatestVersion,
    updateRequired,
    updateAvailable,
    storeUrl: androidStoreUrl,
    message: androidUpdateMessage,
  };
}

function getAccessTokenCookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: durationToMs(jwtExpiresIn, 15 * 60 * 1000),
    path: '/',
  };
}

function getAccessTokenClearCookieOptions() {
  const { maxAge, ...options } = getAccessTokenCookieOptions();
  return options;
}

function getRefreshTokenExpiryDate() {
  return new Date(Date.now() + refreshTokenTtlMs);
}

function getRefreshTokenClearCookieOptions() {
  return {
    ...getAccessTokenClearCookieOptions(),
  };
}

module.exports = {
  androidLatestVersion,
  androidMinimumSupportedVersion,
  androidStoreUrl,
  androidUpdateMessage,
  compareVersions,
  frontendAppPath,
  frontendOrigin,
  frontendUrl,
  getAccessTokenClearCookieOptions,
  getAccessTokenCookieOptions,
  getAllowedOrigins,
  getAndroidAppPolicy,
  getRefreshTokenExpiryDate,
  getRefreshTokenClearCookieOptions,
  isProduction,
  jwtExpiresIn,
  jwtResetSecret,
  jwtSecret,
  normalizeOrigin,
  onlabUrl,
  parseAllowedOrigins,
  port: Number(process.env.PORT) || 5000,
  refreshTokenExpiresIn,
  refreshTokenTtlMs,
  resetTokenExpiresIn,
  validateStartupConfig,
};
