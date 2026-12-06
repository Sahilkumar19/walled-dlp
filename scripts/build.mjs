import { mkdir, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

await mkdir('dist', { recursive: true });
execFileSync('xcrun', ['clang', '-O2', '-fobjc-arc', '-mmacosx-version-min=13.0', 'native/Scanner.m', '-framework', 'Foundation', '-framework', 'PDFKit', '-framework', 'Vision', '-framework', 'ImageIO', '-framework', 'UniformTypeIdentifiers', '-framework', 'CoreGraphics', '-o', 'dist/scanner'], { stdio: 'inherit' });
await Promise.all([
  ...Object.entries({
    'main': 'src/desktop/main.ts', 'preload': 'src/desktop/preload.ts',
  }).map(([name, entry]) => build({ entryPoints: [entry], outfile: 'dist/' + name + '.cjs', platform: 'node', target: 'node22', bundle: true, external: ['electron', 'playwright-core'] })),
  build({ entryPoints: ['src/browser/document.ts'], outfile: 'dist/document.js', platform: 'browser', bundle: true, target: 'chrome120' }),
  build({ entryPoints: ['src/renderer/dashboard.tsx'], outfile: 'dist/dashboard.js', platform: 'browser', bundle: true, minify: true, define: { 'process.env.NODE_ENV': '"production"' } }),
  ...['index.html', 'dashboard.css'].map(name => copyFile('src/renderer/' + name, 'dist/' + name))
]);
