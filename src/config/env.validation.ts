type Environment = Record<string, unknown>;

const requiredKeys = [
  'DB_URI',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'REDIS_URI',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_USER',
  'SMTP_PASS',
  'EMAIL_FROM',
  'AVATAR_UPLOAD_PATH',
] as const;

export function validateEnvironment(environment: Environment): Environment {
  const missing = requiredKeys.filter((key) => {
    const value = environment[key];
    return typeof value !== 'string' || value.trim().length === 0;
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`,
    );
  }

  if (!Number.isFinite(Number(environment.SMTP_PORT))) {
    throw new Error('SMTP_PORT must be a valid number');
  }
  if (!['true', 'false'].includes(String(environment.SMTP_SECURE))) {
    throw new Error('SMTP_SECURE must be either "true" or "false"');
  }

  return environment;
}
