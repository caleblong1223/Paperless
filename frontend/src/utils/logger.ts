export const logger = {
  info: (...args: any[]) => console.log('[Info]', ...args),
  warn: (...args: any[]) => console.warn('[Warn]', ...args),
  error: (...args: any[]) => console.error('[Error]', ...args),
};

export default logger;

