import { getSurfaceSize } from './export-options.mjs';

const PRINT_PAPERS = ['a4', 'letter'];

/** All geometry is in physical millimetres until the final raster mapping. */
export function printLayout(paperId, marginValue) {
  if (!PRINT_PAPERS.includes(paperId)) throw new RangeError('Choose A4 or US Letter.');
  const size = getSurfaceSize(paperId);
  const mm = value => {
    const [, number, unit] = /^(\d+(?:\.\d+)?)(mm|in)$/.exec(value);
    return Number(number) * (unit === 'in' ? 25.4 : 1);
  };
  const width = mm(size.physical.width), height = mm(size.physical.height);
  const maxMargin = Number(((Math.min(width, height) - 1) / 2).toFixed(2));
  const margin = typeof marginValue === 'number' ? marginValue :
    typeof marginValue === 'string' && marginValue.trim() !== '' ? Number(marginValue) : NaN;
  if (!Number.isFinite(margin) || margin < 0 || margin > maxMargin) {
    throw new RangeError(`Enter a margin from 0 to ${maxMargin} mm.`);
  }
  return { size, width, height, margin, dpi: size.dpi,
    pixelWidth: size.width, pixelHeight: size.height,
    contentWidth: width - 2 * margin, contentHeight: height - 2 * margin,
    pointWidth: width * 72 / 25.4, pointHeight: height * 72 / 25.4 };
}

/** Place the unscaled surface at the printable origin and clip it to the margins. */
export function printPageSvg(surface, layout) {
  const { width, height, margin, contentWidth, contentHeight, pixelWidth, pixelHeight } = layout;
  const px = value => value * pixelWidth / width;
  const py = value => value * pixelHeight / height;
  const inner = surface.svg.replace(/^\s*<\?xml[^?]*\?>\s*/, '')
    .replace('<svg ', `<svg x="${px(margin)}" y="${py(margin)}" overflow="hidden" `);
  return {
    width: pixelWidth, height: pixelHeight,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}" viewBox="0 0 ${pixelWidth} ${pixelHeight}"><defs><clipPath id="print-page-clip" clipPathUnits="userSpaceOnUse"><rect x="${px(margin)}" y="${py(margin)}" width="${px(contentWidth)}" height="${py(contentHeight)}"/></clipPath></defs><rect width="${pixelWidth}" height="${pixelHeight}" fill="#ffffff"/><g clip-path="url(#print-page-clip)">${inner}</g></svg>`,
  };
}

/** The PDF library and 300 dpi raster are loaded only for a download. */
export async function makePrintPdf(page, receipt, layout, options) {
  const [{ PDFDocument, PrintScaling }, { rasterizePatternPng }] = await Promise.all([
    import('./pdf-lib-1.17.1.mjs'), import('./png-export.mjs'),
  ]);
  const { blob } = await rasterizePatternPng(page, receipt, options);
  const pdf = await PDFDocument.create();
  pdf.setTitle('Sekka Pattern Studio · Print');
  pdf.setCreator('Sekka Pattern Studio');
  pdf.setSubject([receipt.attribution.required_credit, receipt.attribution.source_url,
    `300 dpi · ${layout.size.label} · ${layout.margin} mm margins`].join('\n'));
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const sheet = pdf.addPage([layout.pointWidth, layout.pointHeight]);
  const image = await pdf.embedPng(await blob.arrayBuffer());
  sheet.drawImage(image, { x: 0, y: 0, width: layout.pointWidth, height: layout.pointHeight });
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
