// Compile strict TypeScript modules for the built-in Node test runner.
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');
require.extensions['.ts'] = (module, filename) => {
  const source = readFileSync(filename, 'utf8');
  module._compile(transformSync(source, { loader: 'ts', format: 'cjs', target: 'node22' }).code, filename);
};
