const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

async function main() {
  // png-to-ico is ESM-only, so it must be loaded with a dynamic import()
  // even from this CommonJS script.
  const { default: pngToIco } = await import('png-to-ico');

  const outDir = path.join(__dirname, '../src/assets');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stop-color="#3E72D0"/>
        <stop offset="1" stop-color="#00C8A0"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="80" fill="url(#g)"/>
    <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central"
          font-family="Inter, Arial, sans-serif" font-weight="800" font-size="260" fill="#ffffff">D</text>
  </svg>`;

  const svgPath = path.join(outDir, 'brand-icon.svg');
  fs.writeFileSync(svgPath, svg);
  console.log('Wrote SVG:', svgPath);

  const sizes = [16, 32, 48, 64, 128, 256];
  const pngBuffers = [];

  for (const size of sizes) {
    const buf = await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();
    pngBuffers.push(buf);
    if (size === 256) {
      const pngPath = path.join(outDir, 'brand-icon.png');
      fs.writeFileSync(pngPath, buf);
      console.log('Wrote PNG:', pngPath);
    }
  }

  const icoBuf = await pngToIco(pngBuffers);
  const icoPath = path.join(outDir, 'brand-icon.ico');
  fs.writeFileSync(icoPath, icoBuf);
  console.log('Wrote ICO:', icoPath);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});