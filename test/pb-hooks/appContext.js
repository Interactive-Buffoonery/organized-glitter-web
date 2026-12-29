import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const module = { exports: {} };
vm.runInNewContext(readFileSync('pb_hooks/app_context.js', 'utf8'), { module });

export const appContext = module.exports;
export const hookGlobals = { __hooks: '', require: () => appContext };

export class MockDynamicModel {
  constructor(defaults = {}) {
    Object.assign(this, defaults);
  }
}

export class MockContext {
  constructor(parent = null, key = '', value = undefined) {
    this.parent = parent;
    this.key = key;
    this.storedValue = value;
  }

  value(key) {
    if (key === this.key) return this.storedValue;
    return this.parent?.value?.(key);
  }
}
