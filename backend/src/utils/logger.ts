import pino, { type Logger } from 'pino';
import type { Env } from '../config/env';

/**
 * Structured JSON logger (similar in spirit to SLF4J + Logback with a JSON encoder).
 * Credentials are redacted so tokens and cookies never reach log files.
 */
export function createLogger(level: Env['LOG_LEVEL']): Logger {
  return pino({
    level,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      censor: '[REDACTED]',
    },
  });
}
