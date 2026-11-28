// Builds the React app and Tailwind CSS into /public.
import * as esbuild from 'esbuild';
import { compile } from 'tailwindcss';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
mkdirSync(join(root, 'public'), { recursive: true });

await esbuild.build({
  entryPoints: [join(root, 'client/src/main.jsx')], bundle: true, minify: true, jsx: 'automatic',
  outfile: join(root, 'public/app.js'), define: { 'process.env.NODE_ENV': '"production"' },
});

const src = join(root, 'client/src');
const candidates = new Set(readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.jsx'))
  .flatMap((f) => readFileSync(join(src, f), 'utf8').split(/[\s"'`{}<>;=]+/)));
const compiler = await compile(readFileSync(join(root, 'client/styles.css'), 'utf8'), {
  base: root,
  loadStylesheet: async (id) => {
    const path = require.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id);
    return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
  },
});
writeFileSync(join(root, 'public/app.css'), compiler.build([...candidates]));
copyFileSync(join(root, 'client/index.html'), join(root, 'public/index.html'));
console.log('Built public/app.js, public/app.css, public/index.html');
