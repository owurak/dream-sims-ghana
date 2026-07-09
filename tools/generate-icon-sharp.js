const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const pngToIco = require('png-to-ico');

async function main() {
  const svgPath = path.join(__dirname, '../src/assets/brand-icon.svg');
  const pngPath = path.join(__dirname, '../src/assets/brand-icon.png');
  const icoPath = path.join(__dirname, '../src/assets/brand-icon.ico');

  if (!fs.existsSync(svgPath)) {
    console.error('SVG not found:', svgPath);
    process.exit(1);
  }

  const svgBuffer = fs.readFileSync(svgPath);
  const pngBuffer = await sharp(svgBuffer)
    .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  fs.writeFileSync(pngPath, pngBuffer);
  console.log('Wrote PNG:', pngPath);

  const icoBuffer = await pngToIco(pngPath);
  fs.writeFileSync(icoPath, icoBuffer);
  console.log('Wrote ICO:', icoPath);
}

main().catch(err => { console.error(err); process.exit(1); });
