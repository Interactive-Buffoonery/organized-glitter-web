import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const module = { exports: {} };
vm.runInNewContext(readFileSync('pb_hooks/app_context.js', 'utf8'), { module });

export const appContext = module.exports;
export const hookGlobals = { __hooks: '', require: () => appContext };
