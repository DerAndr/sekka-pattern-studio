import { validateReceipt } from '../../packages/pattern-composer/index.js';

const DNA_RELEASE = '1.0.0-dna';
const roles = ['Center', 'Branches', 'Tips'];
const identity = [1, 0, 0, 1, 0, 0];
const number = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const multiply = ([a,b,c,d,e,f], [g,h,i,j,k,l]) =>
  [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];

function transformMatrix(text) {
  let result = identity, offset = 0;
  for (const match of text.matchAll(/(rotate|scale|translate)\(([^()]*)\)/g)) {
    if (text.slice(offset, match.index).trim()) throw new Error('Unsupported DNA transform.');
    const args = match[2].trim().split(/[\s,]+/);
    if (!args.every(n => number.test(n))) throw new Error('Invalid DNA transform.');
    const [x,y] = args.map(Number);
    let matrix;
    if (match[1] === 'rotate' && args.length === 1) {
      const angle = x * Math.PI / 180;
      matrix = [Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),0,0];
    } else if (match[1] === 'scale' && [1,2].includes(args.length)) {
      matrix = [x,0,0,y ?? x,0,0];
    } else if (match[1] === 'translate' && [1,2].includes(args.length)) {
      matrix = [1,0,0,1,x,y ?? 0];
    } else throw new Error('Unsupported DNA transform.');
    result = multiply(result, matrix);
    offset = match.index + match[0].length;
  }
  if (text.slice(offset).trim()) throw new Error('Unsupported DNA transform.');
  return result;
}

function flattenPath(d, [a,b,c,e,tx,ty]) {
  const tokens = [];
  let end = 0;
  for (const match of d.matchAll(/[MLCQZ]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)/g)) {
    if (!/^[\s,]*$/.test(d.slice(end, match.index))) throw new Error('Unsupported DNA path.');
    tokens.push(match[0]);
    end = match.index + match[0].length;
  }
  if (!/^[\s,]*$/.test(d.slice(end)) || tokens[0] !== 'M') throw new Error('Invalid DNA path.');
  const output = [], arity = { M:2, L:2, C:6, Q:4, Z:0 };
  const rounded = value => String(Math.round(value * 10000) / 10000);
  for (let i=0; i<tokens.length;) {
    const command = tokens[i++], count = arity[command];
    if (count === undefined) throw new Error('Unsupported DNA path command.');
    output.push(command);
    if (!count) continue;
    let pairs = 0;
    while (i < tokens.length && !Object.hasOwn(arity, tokens[i])) {
      const values = tokens.slice(i, i+count).map(Number);
      if (values.length !== count || !values.every(Number.isFinite)) throw new Error('Invalid DNA coordinates.');
      for (let j=0; j<count; j+=2) {
        const x=values[j], y=values[j+1];
        output.push(rounded(a*x+c*y+tx), rounded(b*x+e*y+ty));
      }
      i += count;
      pairs++;
    }
    if (!pairs) throw new Error('Missing DNA coordinates.');
  }
  return output.join(' ');
}

/** Convert the composer's trusted, generated DNA groups to path-only artwork. */
export function flattenGeneratedDNA(svg) {
  const start = svg.indexOf('</metadata>');
  if (start < 0 || !svg.endsWith('</svg>')) throw new Error('Invalid generated DNA.');
  const content = svg.slice(start + '</metadata>'.length, -'</svg>'.length);
  const stack = [identity], paths = [];
  let end = 0;
  for (const match of content.matchAll(/<g(?:\s[^<>]*)?>|<\/g>|<path\s[^<>]*\/>/g)) {
    if (content.slice(end, match.index).trim()) throw new Error('Unsupported generated DNA.');
    const tag = match[0];
    if (tag === '</g>') {
      if (stack.length === 1) throw new Error('Unbalanced DNA groups.');
      stack.pop();
    } else if (tag.startsWith('<g')) {
      const transform = /\btransform="([^"]*)"/.exec(tag)?.[1];
      stack.push(multiply(stack.at(-1), transform ? transformMatrix(transform) : identity));
    } else {
      const d = /\bd="([^"]+)"/.exec(tag)?.[1];
      const rule = /\bfill-rule="([^"]+)"/.exec(tag)?.[1] || 'nonzero';
      if (!d || !['evenodd','nonzero'].includes(rule)) throw new Error('Invalid DNA path.');
      paths.push({ d: flattenPath(d, stack.at(-1)), fillRule: rule });
    }
    end = match.index + tag.length;
  }
  if (content.slice(end).trim() || stack.length !== 1 || !paths.length) throw new Error('Invalid DNA groups.');
  return paths;
}

function hexDigest(bytes) {
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
}

/** Only a decoded code and verified collection records can create derived artwork. */
export async function createDNAArtwork(code, byId, dna, subtle = globalThis.crypto?.subtle) {
  if (typeof code !== 'string' || !/^[a-z]{1,24}-[a-z]{1,24}-[a-z]{1,24}$/.test(code)) throw new Error('Invalid Crystal DNA code.');
  const ids = dna.decodeDNA(code);
  if (!ids || ids.length !== 3 || dna.encodeDNA(ids) !== code) throw new Error('Unknown Crystal DNA code.');
  const donors = ids.map(id => byId.get(id));
  if (donors.some(d => !d || d.variants?.symmetric?.rotation_order !== 6)) throw new Error('A Crystal DNA donor is unavailable.');
  if (!subtle) throw new Error('Open the studio on localhost to verify artwork hashes.');
  const credits = Object.fromEntries(donors.map(d => [d.id, d.source.credit]));
  const svg = dna.composeDNA(ids, credits);
  const sha256 = hexDigest(await subtle.digest('SHA-256', new TextEncoder().encode(svg)));
  const ref = { motif_id: 'sekka.dna-' + code, artifact_sha256: sha256 };
  const attribution = {
    project: 'Sekka Pattern Studio',
    original_work: 'Modern Crystal DNA composition',
    original_author: 'Modern composition from adapted historical snow-crystal motifs',
    source_institution: 'Historical donor source records',
    source_url: donors[0].source.record,
    required_credit: 'Modern Crystal DNA composition. Adapted sixfold pieces by Sekka Crystal Explorer. ' +
      donors.map((d,i) => roles[i] + ': ' + d.id + ' — ' + d.source.credit + ' (' + d.source.record + ')').join(' | '),
  };
  const asset = { ...ref, viewBox: [-180,-180,360,360], paths: flattenGeneratedDNA(svg) };
  return { ref, asset, attribution, ids, release: DNA_RELEASE };
}

export function validateDNAReceipt(receipt, artwork) {
  validateReceipt(receipt);
  if (receipt.collection_release !== artwork.release || receipt.motifs.length !== 1 ||
      receipt.motifs[0].motif_id !== artwork.ref.motif_id ||
      receipt.motifs[0].artifact_sha256 !== artwork.ref.artifact_sha256 ||
      Object.keys(artwork.attribution).some(key => receipt.attribution[key] !== artwork.attribution[key])) {
    throw new Error('This receipt does not match the modern Crystal DNA composition.');
  }
  return structuredClone(receipt);
}
