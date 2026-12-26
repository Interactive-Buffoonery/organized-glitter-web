import { logger } from './logger';

export const safeEnv = {
  get isDev() {
    return typeof import.meta !== 'undefined' ? import.meta.env?.DEV : false;
  },
  log(...args: unknown[]) {
    if (this.isDev) {
      logger.log(...args);
    }
  },
};
