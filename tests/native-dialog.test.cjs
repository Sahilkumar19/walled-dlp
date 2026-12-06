const { test } = require('node:test');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

test('real macOS confirmation sheet cancels a pending review on abort', async () => {
  const profile = await mkdtemp(join(tmpdir(),'walled-dialog-'));
  try {
    await promisify(execFile)(require('electron'), ['--user-data-dir=' + profile,join(__dirname,'native-host.cjs')], {timeout:15000});
  } finally { await rm(profile,{recursive:true,force:true}); }
});
