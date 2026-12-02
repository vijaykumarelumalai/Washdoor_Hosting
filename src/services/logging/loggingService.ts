import { normalizeError, redactSensitive } from '@/utils/errorNormalizer';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LoggerContext {
  module: string;
}

type LogArguments = unknown[];

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function resolveMinLevel(): LogLevel {
  const isProduction = import.meta.env.PROD === true;
  return isProduction ? 'warn' : 'debug';
}

function sanitizeArguments(args: LogArguments): LogArguments {
  return args.map((arg) =>
    arg instanceof Error ? normalizeError(arg) : redactSensitive(arg)
  );
}

function dispatch(level: LogLevel, prefix: string, args: LogArguments): void {
  const payload = sanitizeArguments(args);
  switch (level) {
    case 'debug':
      console.debug(prefix, ...payload);
      break;
    case 'info':
      console.info(prefix, ...payload);
      break;
    case 'warn':
      console.warn(prefix, ...payload);
      break;
    case 'error':
      console.error(prefix, ...payload);
      break;
    default:
      break;
  }
}

export class ScopedLogger {
  constructor(
    private readonly minLevel: () => LogLevel,
    private readonly context: LoggerContext
  ) {}

  private emit(level: LogLevel, args: LogArguments): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[this.minLevel()]) {
      return;
    }
    dispatch(level, `[Washdoor:${this.context.module}]`, args);
  }

  public debug(...args: LogArguments): void {
    this.emit('debug', args);
  }

  public info(...args: LogArguments): void {
    this.emit('info', args);
  }

  public warn(...args: LogArguments): void {
    this.emit('warn', args);
  }

  public error(...args: LogArguments): void {
    this.emit('error', args);
  }
}

class LoggingService {
  private minLevel: LogLevel = resolveMinLevel();

  public setMinLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  public getMinLevel(): LogLevel {
    return this.minLevel;
  }

  public forContext(module: string): ScopedLogger {
    return new ScopedLogger(() => this.minLevel, { module });
  }
}

export const loggingService = new LoggingService();
export default loggingService;
