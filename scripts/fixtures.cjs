// Regenerate synthetic fixtures using the same installed Chrome used in integration tests.
const { chromium } = require('playwright-core');
const { writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const dir = join(__dirname, '../tests/fixtures');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 200 } });
    for (const [name, text] of [['clean', 'Public sample'], ['sensitive', 'WALLED_SENSITIVE']]) {
      await writeFile(join(dir, name + '.txt'), text + '\n');
      await page.setContent('<body style="margin:40px;font:48px Arial;color:black;background:white">' + text + '</body>');
      const pdf = { width: '900px', height: '200px', printBackground: true };
      await page.pdf({ ...pdf, path: join(dir, name + '.pdf') });
      const png = await page.screenshot({ path: join(dir, name + '.png') });
      if (name === 'sensitive') {
        await page.screenshot({ path: join(dir, 'sensitive.jpg'), type: 'jpeg' });
        const webp = await page.evaluate(async base64 => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + base64;
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = img.width; canvas.height = img.height;
          canvas.getContext('2d').drawImage(img, 0, 0);
          return canvas.toDataURL('image/webp').split(',')[1];
        }, png.toString('base64'));
        await writeFile(join(dir, 'sensitive.webp'), Buffer.from(webp, 'base64'));
        await page.setContent('<body style="margin:0"><img style="width:800px" src="data:image/png;base64,' + png.toString('base64') + '"></body>');
        await page.pdf({ ...pdf, path: join(dir, 'scanned.pdf') });
        await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<p>Public embedded text</p>'));
        await page.pdf({ ...pdf, path: join(dir, 'mixed.pdf') });
      }
    }
    await writeFile(join(dir, 'corrupt.pdf'), '%PDF-1.7\ninvalid fixture');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
