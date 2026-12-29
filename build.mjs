import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
const read = (path) => readFile(path, 'utf8');
const [html, css, license, thirdParty, output] = await Promise.all([
  read('src/index.html'),
  read('src/planner.css'),
  read('LICENSE'),
  read('THREE-LICENSE.txt'),
  build({
    entryPoints: ['src/planner.js'],
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2022',
    write: false,
  }),
]);
const standalone = html
  .replace('/* PLANNER_CSS */', () => css)
  .replace('/* PLANNER_JS */', () => output.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  .replace('</head>', () => '<!-- Room Layout\n' + license + '\nThree.js\n' + thirdParty + '\n-->\n</head>');
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', standalone);
console.log('Open dist/index.html directly in a browser.');
