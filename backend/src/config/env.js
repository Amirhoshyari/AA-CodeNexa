
import 'dotenv/config';
import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum([
    'development',
    'test',
    'production',
  ]).default('development'),

  PORT: z.coerce.number()
    .int()
    .min(1)
    .max(65535)
    .default(3000),

  DB_HOST: z.string().trim().min(1),

  DB_PORT: z.coerce.number()
    .int()
    .min(1)
    .max(65535)
    .default(5432),

  DB_NAME: z.string().trim().min(1),
  DB_USER: z.string().trim().min(1),
  DB_PASSWORD: z.string().min(1),

  DB_SSL: z.enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  JWT_SECRET: z.string().min(32),

  CORS_ORIGINS: z.string().optional(),
}).superRefine((data, context) => {
  if (
    data.NODE_ENV === 'production' &&
    !data.DB_SSL
  ) {
    context.addIssue({
      code: 'custom',
      path: ['DB_SSL'],
      message: 'DB_SSL=true is required in production.',
    });
  }
});

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues.map((issue) => {
    return `${issue.path.join('.')}: ${issue.message}`;
  });

  throw new Error(
    `Invalid environment configuration:\n${details.join('\n')}`,
  );
}

const config = result.data;

function validateOrigins(rawOrigins, isProduction) {
  const origins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error(
      'CORS_ORIGINS must contain at least one origin.',
    );
  }

  for (const origin of origins) {
    let parsed;

    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid CORS origin: ${origin}`);
    }

    if (
      parsed.origin !== origin ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error(`Invalid CORS origin format: ${origin}`);
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`Unsupported CORS protocol: ${origin}`);
    }

    if (
      isProduction &&
      (
        parsed.protocol !== 'https:' ||
        ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)
      )
    ) {
      throw new Error(
        'Production CORS origins must use HTTPS and a public hostname.',
      );
    }
  }

  return origins;
}

let allowedOrigins;

if (config.CORS_ORIGINS) {
  allowedOrigins = validateOrigins(
    config.CORS_ORIGINS,
    config.NODE_ENV === 'production',
  );
} else if (config.NODE_ENV === 'production') {
  throw new Error(
    'CORS_ORIGINS is required in production.',
  );
} else {
  allowedOrigins = [
    'http://127.0.0.1:5500',
    'http://localhost:5500',
  ];
}

export const env = Object.freeze({
  ...config,
  CORS_ORIGINS: Object.freeze(allowedOrigins),
});
