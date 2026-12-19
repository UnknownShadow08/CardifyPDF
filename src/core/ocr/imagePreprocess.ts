/**
 * Preprocesses a cropped PDF image before local OCR:
 * - Removes faint gray watermarks (luminance > 180 -> pure white #ffffff)
 * - Boosts dark text contrast so symbols, subscripts, and fraction bars are crisp
 */
export async function preprocessImageForOcr(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const scale = bitmap.width < 900 ? 2 : 1;
  const width = Math.max(1, bitmap.width * scale);
  const height = Math.max(1, bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    return blob;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // Strip light-gray watermarks and background noise
    if (lum > 182) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
    } else if (lum < 110) {
      // Sharpen dark glyphs
      const darkened = Math.max(0, Math.round(lum * 0.6));
      data[i] = darkened;
      data[i + 1] = darkened;
      data[i + 2] = darkened;
    } else {
      const gray = Math.round(lum);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  return new Promise<Blob>((resolve) => {
    canvas.toBlob((out) => resolve(out ?? blob), 'image/png');
  });
}
