/**
 * Generates a valid multi-page PDF document in memory (no external dependencies)
 * so users can immediately benchmark 250+ page smooth scrolling and cursor zoom.
 */
export function generateBenchmarkPdf(pageCount = 250): Uint8Array {
  const objects: string[] = [];

  // Object 1: Catalog
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages (placeholder, filled after page objects are created)
  objects.push('');

  // Object 3: Font (Helvetica)
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );

  // Object 4: Font Bold (Helvetica-Bold)
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  );

  const pageObjectIds: number[] = [];
  let nextObjId = 5;

  for (let i = 1; i <= pageCount; i++) {
    const pageId = nextObjId++;
    const contentId = nextObjId++;
    pageObjectIds.push(pageId);

    const isLandscape = i % 25 === 0;
    const width = isLandscape ? 792 : 612;
    const height = isLandscape ? 612 : 792;

    const progressWidth = Math.round(((i / pageCount) * (width - 120)) * 10) / 10;

    const streamLines = [
      '0.97 0.98 0.99 rg',
      `40 ${height - 110} ${width - 80} 70 re f`,
      '0.05 0.58 0.53 rg',
      `40 ${height - 110} 6 70 re f`,
      'BT',
      '/F2 20 Tf',
      '0.06 0.09 0.16 rg',
      `60 ${height - 72} Td`,
      `(CardifyPDF Benchmark - Page ${i} of ${pageCount}) Tj`,
      'ET',
      'BT',
      '/F1 11 Tf',
      '0.28 0.33 0.41 rg',
      `60 ${height - 94} Td`,
      `(${isLandscape ? 'Landscape Spread' : 'Portrait Standard'} | ${width}x${height} pt | Virtualized Worker Rendering) Tj`,
      'ET',
      // Progress bar
      '0.89 0.91 0.94 rg',
      `60 ${height - 135} ${width - 120} 6 re f`,
      '0.05 0.58 0.53 rg',
      `60 ${height - 135} ${progressWidth} 6 re f`,
      // Sample body lines
      'BT',
      '/F1 11 Tf',
      '0.12 0.16 0.23 rg',
      `60 ${height - 175} Td`,
      '16 TL',
      `(Section ${(Math.ceil(i / 10))}: High-Speed Virtualized PDF Rendering & Smooth Scroll) Tj T*`,
      `(Test cursor-anchored zoom by holding Ctrl + Mouse Wheel or Trackpad Pinch anywhere on this page.) Tj T*`,
      `(Notice how the exact text under your mouse pointer stays locked in place while zooming.) Tj T*`,
    ];

    for (let line = 1; line <= 22; line++) {
      streamLines.push(
        `(Line ${line.toString().padStart(2, '0')} on page ${i}: Smooth 60/120fps scrolling with zero jumps between page cuts.) Tj T*`
      );
    }

    streamLines.push('ET');
    const stream = streamLines.join('\n');

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`;

  const header = '%PDF-1.4\n';
  const offsets: number[] = [0];
  let currentOffset = header.length;

  for (const obj of objects) {
    offsets.push(currentOffset);
    currentOffset += obj.length;
  }

  const xrefOffset = currentOffset;
  const totalObjects = objects.length + 1;
  let xref = `xref\n0 ${totalObjects}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${offsets[i]!.toString().padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const fullPdf = header + objects.join('') + xref + trailer;

  return new TextEncoder().encode(fullPdf);
}
