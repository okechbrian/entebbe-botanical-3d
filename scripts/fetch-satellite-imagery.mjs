import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ORIGIN_LAT = 0.0630694;
const ORIGIN_LON = 32.4777172;
const R_LAT = 110574;
const R_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function toENU(lat, lon) {
  return [
    Number(((lon - ORIGIN_LON) * R_LON).toFixed(2)),
    Number((-(lat - ORIGIN_LAT) * R_LAT).toFixed(2)),
  ];
}

function latLonToTile(lat, lon, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { x, y };
}

function tileToLatLon(x, y, z) {
  const n = 2 ** z;
  const lon = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lon };
}

async function main() {
  // Zoom 19 (~0.298 meters/pixel — 16x sharper than Zoom 17!), clamped <= 4096px for universal mobile WebGL compatibility
  const zoom = 19;
  const northLat = 0.0681;
  const southLat = 0.0576;
  const westLon = 32.4744;
  const eastLon = 32.4834;

  const nw = latLonToTile(northLat, westLon, zoom);
  const se = latLonToTile(southLat, eastLon, zoom);

  // Clamp to max 16x16 tiles (4096x4096 px) so every mobile & desktop GPU loads full mipmapped resolution
  const cols = Math.min(16, se.x - nw.x + 1);
  const rows = Math.min(16, se.y - nw.y + 1);
  const total = cols * rows;
  console.log(
    `Downloading ${cols}x${rows} (${total}) Zoom-${zoom} Maxar/Esri World Imagery tiles (${cols * 256}x${rows * 256} px @ ~0.30m/px)...`
  );

  const tmpDir = path.resolve(process.cwd(), '.sat_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  // Parallel batch download (16 tiles at a time) for fast execution
  const jobs = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      jobs.push({ r, c, tx: nw.x + c, ty: nw.y + r });
    }
  }

  const concurrency = 16;
  for (let i = 0; i < jobs.length; i += concurrency) {
    const batch = jobs.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async ({ r, c, tx, ty }) => {
        const outTile = path.join(tmpDir, `tile_${r}_${c}.jpg`);
        const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Failed tile ${zoom}/${ty}/${tx}: ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(outTile, buf);
      })
    );
  }

  const outImg = path.resolve(process.cwd(), 'public/textures/entebbe-satellite.jpg');
  const scratchCropsDir = 'C:/Users/y/.gemini/antigravity/brain/42eefd92-da09-40f3-8295-6b0edcbcf47d/scratch';
  fs.mkdirSync(path.dirname(outImg), { recursive: true });
  fs.mkdirSync(scratchCropsDir, { recursive: true });

  // Stitch full 4K mosaic + save 2 zoomed-in inspection quadrants (North Rainforest/Gate/Nursery & South Arboretum/Lakeshore/Cafes)
  const psScript = `
Add-Type -AssemblyName System.Drawing
$tileSize = 256
$cols = ${cols}
$rows = ${rows}
$W = $cols * $tileSize
$H = $rows * $tileSize
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
for ($r = 0; $r -lt $rows; $r++) {
  for ($c = 0; $c -lt $cols; $c++) {
    $imgPath = Join-Path "${tmpDir.replace(/\\/g, '\\\\')}" ("tile_" + $r + "_" + $c + ".jpg")
    $tile = [System.Drawing.Image]::FromFile($imgPath)
    $g.DrawImage($tile, $c * $tileSize, $r * $tileSize, $tileSize, $tileSize)
    $tile.Dispose()
  }
}
$g.Dispose()
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 82L)
$bmp.Save("${outImg.replace(/\\/g, '\\\\')}", $jpegCodec, $encParams)

# Save North & South close-up inspection crops so we can visually inspect real Google-Earth-level features
$halfH = [int]($H / 2)
$rectN = New-Object System.Drawing.Rectangle 0, 0, $W, $halfH
$cropN = $bmp.Clone($rectN, $bmp.PixelFormat)
$cropN.Save("${scratchCropsDir}/zoom19_north.jpg", $jpegCodec, $encParams)
$cropN.Dispose()

$rectS = New-Object System.Drawing.Rectangle 0, $halfH, $W, ($H - $halfH)
$cropS = $bmp.Clone($rectS, $bmp.PixelFormat)
$cropS.Save("${scratchCropsDir}/zoom19_south.jpg", $jpegCodec, $encParams)
$cropS.Dispose()

$bmp.Dispose()
`;

  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const topLeftLL = tileToLatLon(nw.x, nw.y, zoom);
  const botRightLL = tileToLatLon(nw.x + cols, nw.y + rows, zoom);
  const [minX, minZ] = toENU(topLeftLL.lat, topLeftLL.lon);
  const [maxX, maxZ] = toENU(botRightLL.lat, botRightLL.lon);

  const meta = {
    source: 'Esri World Imagery (Maxar/Earthstar Geographics Ultra-HD Zoom 19)',
    zoom,
    widthPx: cols * 256,
    heightPx: rows * 256,
    minX,
    maxX,
    minZ,
    maxZ,
    northLat: Number(topLeftLL.lat.toFixed(7)),
    southLat: Number(botRightLL.lat.toFixed(7)),
    westLon: Number(topLeftLL.lon.toFixed(7)),
    eastLon: Number(botRightLL.lon.toFixed(7)),
    fetchedAt: new Date().toISOString(),
  };

  const metaPath = path.resolve(process.cwd(), 'src/data/satellite-meta.json');
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
  const stat = fs.statSync(outImg);
  console.log(
    `Saved Zoom-${zoom} stitched satellite imagery (${cols * 256}x${rows * 256} px, ${(stat.size / 1024 / 1024).toFixed(2)} MB) to ${outImg}`
  );
  console.log('ENU bounds:', { minX, maxX, minZ, maxZ });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
