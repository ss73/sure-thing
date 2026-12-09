// Builds the question bundles from content/staging and copies them to public/questions.
// Usage: node scripts/content.mjs [--if-missing]
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const content = join(root, 'content');
const out = join(root, 'public', 'questions');

if (process.argv.includes('--if-missing') && existsSync(join(out, 'manifest.json'))) process.exit(0);

const py = process.env.PYTHON || 'python3';
const run = (...args) => execFileSync(py, ['-I', ...args], { cwd: content, stdio: 'inherit' });
run('tools/validate.py', ...['arts', 'entertainment', 'food', 'geography', 'history', 'science', 'sports', 'technology'].map((c) => `staging/${c}.json`));
run('tools/build_db.py');
run('tools/export_bundles.py');

rmSync(out, { recursive: true, force: true });
cpSync(join(content, 'dist', 'questions'), out, { recursive: true });
console.log(`Copied question bundles to ${out}`);
