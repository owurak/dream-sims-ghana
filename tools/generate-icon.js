const { Jimp } = require('jimp');
const pngToIco = require('png-to-ico');
const fs = require('fs');
const path = require('path');

async function main() {
  const size = 256;
  const image = new Jimp(size, size);

  // background gradient from #3E72D0 to #00C8A0
  const start = { r: 62, g: 114, b: 208 };
  const end = { r: 0, g: 200, b: 160 };
  for (let y = 0; y < size; y++) {
    const t = y / (size - 1);
    const r = Math.round(start.r + (end.r - start.r) * t);
    const g = Math.round(start.g + (end.g - start.g) * t);
    const b = Math.round(start.b + (end.b - start.b) * t);
    const color = Jimp.rgbaToInt(r, g, b, 255);
    for (let x = 0; x < size; x++) image.setPixelColor(color, x, y);
  }

  // draw simple house: roof triangle
  const apexX = Math.floor(size / 2);
  const apexY = 48;
  const baseY = 120;
  const halfWidth = 80;
  for (let y = apexY; y <= baseY; y++) {
    const t = (y - apexY) / (baseY - apexY);
    const left = Math.floor(apexX - halfWidth * (1 - t));
    const right = Math.floor(apexX + halfWidth * (1 - t));
    for (let x = left; x <= right; x++) {
      image.setPixelColor(0xffffffff, x, y);
    }
  }

  // house body
  const bodyTop = baseY;
  const bodyBottom = 188;
  const bodyLeft = apexX - 56;
  const bodyRight = apexX + 56;
  for (let y = bodyTop; y <= bodyBottom; y++) {
    for (let x = bodyLeft; x <= bodyRight; x++) image.setPixelColor(0xffffffff, x, y);
  }

  // door
  const doorW = 28; const doorH = 44;
  const doorLeft = apexX - Math.floor(doorW/2);
  const doorTop = bodyBottom - doorH + 1;
  for (let y = doorTop; y <= bodyBottom; y++) {
    for (let x = doorLeft; x < doorLeft + doorW; x++) image.setPixelColor(0xff2e2e2e, x, y);
  }

  // write PNG
  const pngPath = path.join(__dirname, '../src/assets/brand-icon.png');
  await image.writeAsync(pngPath);
  console.log('Wrote PNG:', pngPath);

  // create ICO
  const icoBuffer = await pngToIco(pngPath);
  const icoPath = path.join(__dirname, '../src/assets/brand-icon.ico');
  fs.writeFileSync(icoPath, icoBuffer);
  console.log('Wrote ICO:', icoPath);
}

main().catch(err => { console.error(err); process.exit(1); });
