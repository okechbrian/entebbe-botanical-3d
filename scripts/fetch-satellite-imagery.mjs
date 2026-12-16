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
  const zoom = 17;
  // Park bounds + generous margin around Entebbe Botanical Gardens & Lake Victoria shore
  const northLat = 0.0692;
  const southLat = 0.0568;
  const westLon = 32.4735;
  const eastLon = 32.4848;

  const nw = latLonToTile(northLat, westLon, zoom);
  const se = latLonToTile(southLat, eastLon, zoom);

  const cols = se.x - nw.x + 1;
  const rows = se.y - nw.y + 1;
  console.log(`Downloading ${cols}x${rows} (${cols * rows}) Esri World Imagery tiles at zoom ${zoom}...`);

  const tmpDir = path.resolve(process.cwd(), '.sat_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = nw.x + c;
      const ty = nw.y + r;
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed tile ${zoom}/${ty}/${tx}: ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(path.join(tmpDir, `tile_${r}_${c}.jpg`), buf);
    }
  }

  const outImg = path.resolve(process.cwd(), 'public/textures/entebbe-satellite.jpg');
  fs.mkdirSync(path.dirname(outImg), { recursive: true });

  // Stitch tiles cleanly via Windows .NET System.Drawing
  const psScript = `
Add-Type -AssemblyName System.Drawing
$tileSize = 256
$cols = ${cols}
$rows = ${rows}
$bmp = New-Object System.Drawing.Bitmap ($cols * $tileSize), ($rows * $tileSize)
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
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 86L)
$bmp.Save("${outImg.replace(/\\/g, '\\\\')}", $jpegCodec, $encParams)
$bmp.Dispose()
`;

  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // Compute exact ENU world bounding box of the stitched tile mosaic
  const topLeftLL = tileToLatLon(nw.x, nw.y, zoom);
  const botRightLL = tileToLatLon(se.x + 1, se.y + 1, zoom);
  const [minX, minZ] = toENU(topLeftLL.lat, topLeftLL.lon);
  const [maxX, maxZ] = toENU(botRightLL.lat, botRightLL.lon);

  const meta = {
    source: 'Esri World Imagery (Maxar/Earthstar Geographics)',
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
  console.log(`Saved stitched satellite imagery (${(stat.size / 1024).toFixed(1)} KB) to ${outImg}`);
  console.log('ENU bounds:', { minX, maxX, minZ, maxZ });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
