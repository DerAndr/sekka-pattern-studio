export function parseMotif(bytes, motif_id, artifact_sha256) {
  const document = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'image/svg+xml');
  const svg = document.documentElement;
  if (svg.localName !== 'svg' || svg.namespaceURI !== 'http://www.w3.org/2000/svg' || document.querySelector('parsererror')) throw new Error('Invalid SVG.');
  const viewBox = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (viewBox.length !== 4 || !viewBox.every(Number.isFinite) || viewBox[2] <= 0 || viewBox[3] <= 0) throw new Error('Invalid viewBox.');
  const paths = [];
  for (const child of svg.children) {
    if (child.localName === 'metadata') continue;
    if (child.localName !== 'path' || child.namespaceURI !== svg.namespaceURI || child.children.length || child.hasAttribute('transform')) throw new Error('Unsupported artwork.');
    const d = child.getAttribute('d');
    const fillRule = child.getAttribute('fill-rule') || 'nonzero';
    if (!d || !/^[\s\d.,+\-eEaAcChHlLmMqQsStTvVzZ]+$/.test(d) || !['evenodd', 'nonzero'].includes(fillRule)) throw new Error('Invalid SVG path.');
    paths.push({ d, fillRule });
  }
  if (!paths.length) throw new Error('No artwork paths.');
  return { motif_id, artifact_sha256, viewBox, paths };
}
