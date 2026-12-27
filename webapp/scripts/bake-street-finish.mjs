// Run manually when finishAssets.mjs artwork changes. Use the same browser
// rasterizer as the old runtime. This script is never run on deploy.
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {bicycleSVG, finishSVG} from '../src/games/tirana-street-detail/finishAssets.mjs';

const dest = new URL('../src/games/tirana-street-detail/finish/', import.meta.url);
await mkdir(dest, {recursive:true});
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
});
try {
  console.log('Chromium', browser.version());
  const page = await browser.newPage();
  async function bake(name, svg) {
    const png = await page.evaluate(async markup => {
      const url = URL.createObjectURL(new Blob([markup], {type:'image/svg+xml'}));
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
      } finally {
        URL.revokeObjectURL(url);
      }
    }, svg);
    const original = Buffer.from(png,'base64');
    const compact = await sharp(original).png({compressionLevel:9}).toBuffer();
    const pixels = bytes => sharp(bytes).ensureAlpha().raw().toBuffer();
    if (!(await pixels(original)).equals(await pixels(compact))) throw Error('Raster changed: '+name);
    await writeFile(new URL(name+'.png', dest), compact);
    console.log(name, compact.length, 'bytes, RGBA match');
  }
  for (const size of [1024,2048]) {
    for (const key of ['color','normal','orm']) await bake(key+'-'+size,finishSVG(key,size));
  }
  await bake('bicycle',bicycleSVG());
} finally {
  await browser.close();
}
