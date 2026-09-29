import sharp from "sharp";
import fs from "fs";

const source = process.env.A_PLUS_ICON_SOURCE || "public/brand/profe-a-icon.png";

if (!fs.existsSync(source)) {
  throw new Error(`Icon source file not found: ${source}`);
}

async function makeIcon(size, output) {
  const border = Math.max(2, Math.round(size * 0.025));
  const circleSize = Math.round(size * 0.88);
  const purple = "#6D28D9";

  const svgBase = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="${Math.max(1, Math.round(size * 0.015))}" stdDeviation="${Math.max(1, Math.round(size * 0.018))}" flood-color="#000000" flood-opacity="0.15"/>
      </filter>
    </defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${circleSize / 2 - border}" fill="#FFFFFF" stroke="${purple}" stroke-width="${border}" filter="url(#softShadow)"/>
  </svg>`;

  const innerSize = Math.round(size * 0.78);
  const innerOffset = Math.round((size - innerSize) / 2);

  const icon = await sharp(source)
    .resize(innerSize, innerSize, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 }, kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: Buffer.from(svgBase), top: 0, left: 0 },
      { input: icon, top: innerOffset, left: innerOffset },
    ])
    .png()
    .toFile(output);

  console.log(`✓ ${output} (${size}x${size})`);
}

fs.mkdirSync("public/brand", { recursive: true });
fs.mkdirSync("src/app", { recursive: true });
fs.mkdirSync("scripts", { recursive: true });

// Brand assets
await makeIcon(192, "public/brand/profe-a-icon.png");
await makeIcon(192, "public/brand/profe-a-icon-light.png");
await makeIcon(192, "public/brand/profe-a-icon-dark.png");

// Favicon variants (same premium icon for both modes)
await makeIcon(64, "public/favicon.png");
await makeIcon(64, "public/favicon-light.png");
await makeIcon(64, "public/favicon-dark.png");

// App icons
await makeIcon(192, "public/icon-192.png");
await makeIcon(192, "public/icon-192-light.png");
await makeIcon(192, "public/icon-192-dark.png");
await makeIcon(512, "public/icon-512.png");
await makeIcon(512, "public/icon-512-light.png");
await makeIcon(512, "public/icon-512-dark.png");

// Apple touch icon
await makeIcon(180, "public/apple-icon.png");

// Next.js App Router auto icons
await makeIcon(192, "src/app/icon.png");
await makeIcon(180, "src/app/apple-icon.png");

console.log("\nA_PLUS_PREMIUM_ICONS_CREATED");
