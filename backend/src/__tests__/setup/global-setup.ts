import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { prepararEntornoDeTest } from './test-env';

export default async function globalSetup() {
  prepararEntornoDeTest();

  // Se llama al CLI directamente y sin buscar actualizaciones: con npx tarda mucho más.
  const raiz = path.resolve(__dirname, '../../..');
  const prismaCli = path.join(raiz, 'node_modules/prisma/build/index.js');

  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: raiz,
    env: { ...process.env, CHECKPOINT_DISABLE: '1' },
    stdio: 'pipe',
  });
}
