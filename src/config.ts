export interface Config {
  host: string;
  port: number;
  databaseUrl: string;
  sessionIdleHours: number;
  sessionMaxDays: number;
}

function positiveNumber(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid ${name}: ${raw}`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawPort = env.PORT === undefined || env.PORT === "" ? "3000" : env.PORT;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  return {
    host: env.HOST || "127.0.0.1",
    port,
    databaseUrl: env.DATABASE_URL || "./data/inventory.db",
    sessionIdleHours: positiveNumber(env, "SESSION_IDLE_HOURS", 12),
    sessionMaxDays: positiveNumber(env, "SESSION_MAX_DAYS", 7),
  };
}
