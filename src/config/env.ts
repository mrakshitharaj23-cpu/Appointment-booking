import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

const databaseSchema = z.object({
  DATABASE_URL: nonEmpty.refine(
    (val) => val.startsWith("postgres://") || val.startsWith("postgresql://"),
    "DATABASE_URL must be a valid PostgreSQL connection string",
  ),
});

const valkeySchema = z.object({
  VALKEY_URL: nonEmpty.refine(
    (val) => val.startsWith("redis://") || val.startsWith("rediss://"),
    "VALKEY_URL must start with redis:// or rediss://",
  ),
});

const kafkaSchema = z.object({
  KAFKA_BROKERS: nonEmpty,
  KAFKA_USERNAME: z.string().trim().optional().default(""),
  KAFKA_PASSWORD: z.string().trim().optional().default(""),
  KAFKA_CLIENT_ID: z.string().trim().min(1).default("schedula"),
  KAFKA_SSL: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v.toLowerCase() !== "false"),
  KAFKA_CA_CERT: z.string().optional().default(""),
  KAFKA_ACCESS_CERT: z.string().optional().default(""),
  KAFKA_ACCESS_KEY: z.string().optional().default(""),
  KAFKA_SASL_MECHANISM: z
    .enum(["plain", "scram-sha-256", "scram-sha-512"])
    .optional()
    .default("scram-sha-256"),
});

const sessionSchema = z.object({
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters long"),
});

const smtpSchema = z.object({
  SMTP_HOST: z.string().trim().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_USER: z.string().trim().optional().default(""),
  SMTP_PASSWORD: z.string().trim().optional().default(""),
  SMTP_FROM: z.string().trim().optional().default("Schedula <no-reply@schedula.local>"),
});

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

function formatZodIssues(prefix: string, issues: z.ZodIssue[]): string {
  const details = issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  return `${prefix} configuration error: ${details}. Check your .env file against .env.example.`;
}

export function getDatabaseConfig() {
  const parsed = databaseSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new ConfigurationError(formatZodIssues("PostgreSQL", parsed.error.issues));
  }
  return parsed.data;
}

export function getValkeyConfig() {
  const parsed = valkeySchema.safeParse(process.env);
  if (!parsed.success) {
    throw new ConfigurationError(formatZodIssues("Valkey", parsed.error.issues));
  }
  return parsed.data;
}

export function hasValkeyConfig(): boolean {
  return Boolean(process.env.VALKEY_URL?.trim());
}

export function getKafkaConfig() {
  const parsed = kafkaSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new ConfigurationError(formatZodIssues("Kafka", parsed.error.issues));
  }
  return {
    ...parsed.data,
    brokers: parsed.data.KAFKA_BROKERS.split(",")
      .map((b) => b.trim())
      .filter(Boolean),
  };
}

export function hasKafkaConfig(): boolean {
  return Boolean(process.env.KAFKA_BROKERS?.trim());
}

export function getSessionSecret(): Uint8Array {
  const parsed = sessionSchema.safeParse(process.env);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== "production") {
      // Allow local dev startup without crashing before .env is finalized, while still warning in diagnostics
      const fallback = process.env.SESSION_SECRET || "schedula-dev-only-insecure-secret-change-me";
      return new TextEncoder().encode(fallback);
    }
    throw new ConfigurationError(formatZodIssues("Session", parsed.error.issues));
  }
  return new TextEncoder().encode(parsed.data.SESSION_SECRET);
}

export function getSmtpConfig() {
  const parsed = smtpSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new ConfigurationError(formatZodIssues("SMTP", parsed.error.issues));
  }
  const configured = Boolean(parsed.data.SMTP_HOST);
  return { ...parsed.data, configured };
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
}

export function inspectEnvHealth() {
  const checks: Record<string, { configured: boolean; error?: string }> = {};

  for (const [name, fn] of [
    ["postgres", getDatabaseConfig],
    ["valkey", getValkeyConfig],
    ["kafka", getKafkaConfig],
  ] as const) {
    try {
      fn();
      checks[name] = { configured: true };
    } catch (err) {
      checks[name] = {
        configured: false,
        error: err instanceof Error ? err.message : "Invalid configuration",
      };
    }
  }

  const sessionOk = sessionSchema.safeParse(process.env);
  checks.session = sessionOk.success
    ? { configured: true }
    : {
        configured: false,
        error: formatZodIssues("Session", sessionOk.error.issues),
      };

  const smtp = getSmtpConfig();
  checks.smtp = { configured: smtp.configured };

  return checks;
}
