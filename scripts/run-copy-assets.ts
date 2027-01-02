import { copyAssets } from './copy-assets.js';

// Entry point kept apart from `copy-assets.ts`, so a test can import that
// module without copying anything.
try {
  await copyAssets();
} catch (error) {
  console.error('[copy-assets] Error copying assets:', error);
  process.exit(1);
}
