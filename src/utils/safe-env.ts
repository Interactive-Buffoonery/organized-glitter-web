import { logger } from './logger';

export const safeEnv = {
  get NODE_ENV() {
    return typeof import.meta !== 'undefined' ? import.meta.env?.MODE : 'production';
  },
  get isDev() {
    return typeof import.meta !== 'undefined' ? import.meta.env?.DEV : false;
  },
  get isTest() {
    return typeof import.meta !== 'undefined'
      ? import.meta.env?.MODE === 'test' || import.meta.env?.VITEST === 'true'
      : false;
  },
  get isProduction() {
    return !this.isDev && !this.isTest;
  },
  log(...args: unknown[]) {
    if (this.isDev) {
      logger.log(...args);
    }
  },
};
