/**
 * Built-in Demo Assets for HelixVault
 * ---------------------------------------------------------------------------
 * 1. A rich sample text archive document (UTF-8) so text diffs are crystal clear.
 * 2. A real uncompressed 24-bit BMP image created from our scientific DNA helix
 *    illustration! Using uncompressed BMP is a deliberate engineering trick:
 *    unlike compressed PNG/JPEG (where a single lost byte can hide the entire
 *    image), losing strands inside a BMP visibly shows pixel glitch bands side
 *    by side against the original image.
 */

export const DEMO_IMAGE_URL = demoHelixImageUrl;

export function buildDemoTextFile(): { name: string; type: string; bytes: Uint8Array } {
  const content = `HELIXVAULT ARCHIVAL MANIFEST — SAMPLE DOCUMENT
==============================================
Record ID: HV-2026-ARCHIVE-0042
Subject: Why Synthetic DNA Outlasts Magnetic and Optical Media

1. Physical Density Advantage
   Nature already solved ultra-dense archival storage. Every nucleotide
   carries 2 bits of digital information (A=00, C=01, G=10, T=11). At the
   theoretical ceiling calculated by Erlich & Zielinski (Science, 2017),
   one gram of DNA stores roughly 215 petabytes—enough to fit every film
   ever made inside a container smaller than a sugar cube.

2. Longevity Without Active Power
   Hard drives spin, wear bearings, and require constant cooling water.
   Tape libraries need climate-controlled vaults and migration every decade.
   Dried, silica-encapsulated DNA sits passively at room temperature for
   centuries with virtually zero continuous electricity or water draw.

3. Biochemical Constraints Solved by HelixVault
   - Fixed 32-byte payload per strand wrapped in 16-nt primers.
   - Rotating 2-bit mapping + 64 balanced XOR masks keep GC between 40%–60%
     and prevent homopolymer runs longer than 3 identical bases.
   - Per-strand CRC-16 checksum detects mutations and length shifts (indels).
   - Systematic Reed-Solomon parity over GF(2^8) rebuilds lost strands.

4. Verification Checklist
   Encode -> Inject Damage -> Reconstruct -> Confirm SHA-256 Match.
   "Data written in chemistry survives civilizations, not just server racks."

End of manifest.
`;
  const encoder = new TextEncoder();
  return {
    name: 'helixvault_manifest.txt',
    type: 'text/plain',
    bytes: encoder.encode(content),
  };
}

/**
 * Convert an HTMLCanvasElement pixel buffer into a valid 24-bit uncompressed BMP.
 * Because pixel rows are stored verbatim, losing a DNA strand shows real missing
 * pixel bands in the recovered image instead of crashing the browser image decoder.
 */
function canvasToBmp24(canvas: HTMLCanvasElement): Uint8Array {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize canvas 2D context for BMP encoding.');
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Each BMP scanline must be padded to a multiple of 4 bytes
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new Uint8Array(fileSize);
  const view = new DataView(buffer.buffer);

  // BITMAPFILEHEADER (14 bytes)
  buffer[0] = 0x42; // 'B'
  buffer[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true); // pixel data offset

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // bottom-up rows
  view.setUint16(26, 1, true); // color planes
  view.setUint16(28, 24, true); // 24 bits per pixel (BGR)
  view.setUint32(30, 0, true); // BI_RGB uncompressed
  view.setUint32(34, pixelArraySize, true);

  let offset = 54;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      buffer[offset + x * 3] = data[idx + 2]; // Blue
      buffer[offset + x * 3 + 1] = data[idx + 1]; // Green
      buffer[offset + x * 3 + 2] = data[idx]; // Red
    }
    offset += rowStride;
  }

  return buffer;
}

/**
 * Draw a crisp procedural scientific DNA helix fallback if the generated image fails to load.
 */
function drawFallbackHelixCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#040a14');
  grad.addColorStop(0.5, '#0a1f36');
  grad.addColorStop(1, '#061520');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle laboratory grid
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Draw double helix rungs and backbones
  for (let x = 12; x < width - 12; x += 5) {
    const t = (x / width) * Math.PI * 3.5;
    const y1 = height / 2 + Math.sin(t) * (height * 0.28);
    const y2 = height / 2 + Math.sin(t + Math.PI) * (height * 0.28);
    ctx.strokeStyle = x % 10 === 0 ? '#10b981' : '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
    ctx.stroke();

    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.arc(x, y1, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(x, y2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

/**
 * Load the generated HelixVault image, resize to 128×96, and encode as a compact
 * ~36 KB uncompressed 24-bit BMP so demos run almost instantaneously and partial
 * strand loss produces unmistakable visual corruption.
 */
export async function buildDemoImageFile(): Promise<{ name: string; type: string; bytes: Uint8Array }> {
  const width = 128;
  const height = 96;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = DEMO_IMAGE_URL;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, width, height);

    return {
      name: 'helix_sample.bmp',
      type: 'image/bmp',
      bytes: canvasToBmp24(canvas),
    };
  } catch {
    const fallbackCanvas = drawFallbackHelixCanvas(width, height);
    return {
      name: 'helix_sample.bmp',
      type: 'image/bmp',
      bytes: canvasToBmp24(fallbackCanvas),
    };
  }
}

/** Convert raw bytes to a safe Object URL for side-by-side image preview. */
export function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  const copy = bytes.slice();
  const blob = new Blob([copy.buffer], { type: mimeType || 'application/octet-stream' });
  return URL.createObjectURL(blob);
}

/** Check if a file can be previewed as UTF-8 text. */
export function isTextFile(fileName: string, mimeType: string): boolean {
  if (mimeType.startsWith('text/')) return true;
  if (['application/json', 'application/xml', 'application/javascript'].includes(mimeType)) return true;
  return /\.(txt|md|csv|json|xml|html|css|js|ts|py|log|svg|fasta|fa)$/i.test(fileName);
}

/** Check if a file can be previewed as an image. */
export function isImageFile(fileName: string, mimeType: string): boolean {
  if (mimeType.startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fileName);
}
import demoHelixImageUrl from '../assets/images/demo_helix_sample_1798464969708.jpg';

