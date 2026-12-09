import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

const parseIntEnv = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

export const env = {
  port: parseIntEnv(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  clientUrl: process.env.CLIENT_URL ?? 'http://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/jusu_portal',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-production-32ch',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-in-production-32ch',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  maxLoginAttempts: parseIntEnv(process.env.MAX_LOGIN_ATTEMPTS, 5),
  lockoutMinutes: parseIntEnv(process.env.LOCKOUT_MINUTES, 15),
  maxActiveClubs: parseIntEnv(process.env.MAX_ACTIVE_CLUBS, 5),
  majorBudgetThresholdEtb: parseIntEnv(process.env.MAJOR_BUDGET_THRESHOLD_ETB, 5000),
  uploadDir: process.env.UPLOAD_DIR ?? path.resolve(process.cwd(), 'uploads'),
  maxFileSizeMb: parseIntEnv(process.env.MAX_FILE_SIZE_MB, 5),
};
