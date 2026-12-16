import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export function resolvePlaywright() {
  try { return require.resolve('playwright-core'); }
  catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    throw new Error('This explicit browser Mock command requires playwright-core. Provide it in the execution environment or use your project browser tool; Forgeway does not install it automatically.');
  }
}

export function loadChromium() {
  return require(resolvePlaywright()).chromium;
}
