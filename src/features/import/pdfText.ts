import { Unzlib } from 'fflate';

/**
 * Positioned text of a PDF, read on the phone with no native module.
 *
 * Why not pdf.js: it needs a worker, `ReadableStream`, `Promise.withResolvers`,
 * `structuredClone`, `DOMMatrix`… none of which is guaranteed under Hermes in
 * Expo Go, and it adds 1.5 to 2 MB. The sheets we import are printed by a
 * browser (Chrome / Skia): plain objects, Flate streams, Type0 fonts with a
 * `ToUnicode` map. This reader covers that, and the usual variants (xref
 * tables or streams, object streams, simple fonts), with the only dependency
 * `fflate` (inflate, pure JS, ~8 KB used). Nothing here needs a polyfill: no
 * `TextDecoder`, no `Promise.withResolvers`, no `structuredClone`, only
 * `Uint8Array`, `Map`, `String.fromCharCode` and regular expressions.
 *
 * Not handled, and reported as an `unsupported` error rather than guessed:
 * encryption, LZW / ASCII85 streams, fonts with neither `ToUnicode` nor a
 * 1-byte encoding, scanned pages (no text at all).
 */

export interface PdfTextItem {
  /** One run of text on one line, spaces normalised (no-break spaces become plain spaces). */
  str: string;
  /** Left of the first glyph, in points from the left edge of the page. */
  x: number;
  /** Baseline, in points from the TOP edge of the page (grows downwards). */
  y: number;
  /** Size in points, after the page transformation. */
  fontSize: number;
  /** Horizontal extent of the run, in points. */
  width: number;
}

/**
 * A coloured (saturated) filled shape. Browsers print a ticked checkbox as a
 * blue filled box, which is the only trace of what is ticked on a sheet, so
 * these shapes are reported next to the text. Grey, black and white fills are
 * not reported.
 */
export interface PdfFill {
  x: number;
  /** Top edge, in points from the top of the page. */
  y: number;
  width: number;
  height: number;
  /** 0-255. */
  rgb: [number, number, number];
}

export interface PdfPageText {
  /** 1-based. */
  page: number;
  width: number;
  height: number;
  /** In content-stream order. */
  items: PdfTextItem[];
  fills: PdfFill[];
}

export type PdfTextErrorCode = 'not_pdf' | 'encrypted' | 'corrupt' | 'unsupported' | 'no_text';

export class PdfTextError extends Error {
  code: PdfTextErrorCode;
  constructor(code: PdfTextErrorCode, message: string) {
    super(message);
    this.name = 'PdfTextError';
    this.code = code;
  }
}

/** Total inflated bytes allowed per document: a 12 MB file can otherwise inflate to GB and kill the app. */
const MAX_INFLATED_BYTES = 50 * 1024 * 1024;
/** Total ToUnicode entries allowed per document (one `bfrange` can claim 65,536 alone). */
const MAX_TOUNICODE_ENTRIES = 100_000;
/** Input fed to the inflater at a time: bounds the output of one push to ~1000x this (4 MB). */
const INFLATE_CHUNK = 4096;

// ---------------------------------------------------------------------------
// Objects

class Name {
  name: string;
  constructor(name: string) {
    this.name = name;
  }
}

class Ref {
  num: number;
  constructor(num: number) {
    this.num = num;
  }
}

/** Literal or hex string, as a string of bytes (one char per byte). */
class PdfString {
  bytes: string;
  constructor(bytes: string) {
    this.bytes = bytes;
  }
}

class Operator {
  op: string;
  constructor(op: string) {
    this.op = op;
  }
}

type Dict = Map<string, Obj>;
type Obj = number | boolean | null | Name | Ref | PdfString | Operator | Obj[] | Dict | Stream;

class Stream {
  dict: Dict;
  start: number;
  end: number;
  constructor(dict: Dict, start: number, end: number) {
    this.dict = dict;
    this.start = start;
    this.end = end;
  }
}

const isDict = (o: Obj | undefined): o is Dict => o instanceof Map;
const isName = (o: Obj | undefined, value?: string): o is Name =>
  o instanceof Name && (value === undefined || o.name === value);

// ---------------------------------------------------------------------------
// Lexer

const WS = ' \t\r\n\f\0';
const DELIMITERS = '()<>[]{}/%';
const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

function isRegular(ch: string): boolean {
  return ch !== '' && !WS.includes(ch) && !DELIMITERS.includes(ch);
}

type Token = Obj | '[' | ']' | '<<' | '>>' | undefined;

class Lexer {
  s: string;
  p: number;
  constructor(s: string, p = 0) {
    this.s = s;
    this.p = p;
  }

  skipSpace(): void {
    const s = this.s;
    while (this.p < s.length) {
      const ch = s[this.p];
      if (WS.includes(ch)) this.p += 1;
      else if (ch === '%') {
        while (this.p < s.length && s[this.p] !== '\n' && s[this.p] !== '\r') this.p += 1;
      } else break;
    }
  }

  /** Next token; `undefined` at the end of the input. Keywords come back as `Operator`. */
  next(): Token {
    this.skipSpace();
    const s = this.s;
    if (this.p >= s.length) return undefined;
    const ch = s[this.p];
    if (ch === '/') return this.name();
    if (ch === '(') return this.literalString();
    if (ch === '<') {
      if (s[this.p + 1] === '<') {
        this.p += 2;
        return '<<';
      }
      return this.hexString();
    }
    if (ch === '>') {
      if (s[this.p + 1] === '>') {
        this.p += 2;
        return '>>';
      }
      this.p += 1;
      return this.next();
    }
    if (ch === '[' || ch === ']') {
      this.p += 1;
      return ch;
    }
    if (ch === '{' || ch === '}' || ch === ')') {
      this.p += 1;
      return this.next();
    }
    const start = this.p;
    while (this.p < s.length && isRegular(s[this.p])) this.p += 1;
    const word = s.slice(start, this.p);
    if (NUMBER_RE.test(word)) return Number(word);
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    return new Operator(word);
  }

  private name(): Name {
    const s = this.s;
    this.p += 1;
    const start = this.p;
    while (this.p < s.length && isRegular(s[this.p])) this.p += 1;
    const raw = s.slice(start, this.p);
    return new Name(raw.includes('#') ? raw.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) : raw);
  }

  private literalString(): PdfString {
    const s = this.s;
    this.p += 1;
    let depth = 1;
    let out = '';
    while (this.p < s.length) {
      const ch = s[this.p];
      this.p += 1;
      if (ch === '\\') {
        const e = s[this.p];
        this.p += 1;
        if (e === 'n') out += '\n';
        else if (e === 'r') out += '\r';
        else if (e === 't') out += '\t';
        else if (e === 'b') out += '\b';
        else if (e === 'f') out += '\f';
        else if (e >= '0' && e <= '7') {
          let digits = e;
          while (digits.length < 3 && s[this.p] >= '0' && s[this.p] <= '7') {
            digits += s[this.p];
            this.p += 1;
          }
          out += String.fromCharCode(parseInt(digits, 8) & 255);
        } else if (e === '\r') {
          if (s[this.p] === '\n') this.p += 1;
        } else if (e !== '\n') out += e ?? '';
      } else if (ch === '(') {
        depth += 1;
        out += ch;
      } else if (ch === ')') {
        depth -= 1;
        if (depth === 0) break;
        out += ch;
      } else out += ch;
    }
    return new PdfString(out);
  }

  private hexString(): PdfString {
    const s = this.s;
    this.p += 1;
    let hex = '';
    while (this.p < s.length && s[this.p] !== '>') {
      if (/[0-9a-fA-F]/.test(s[this.p])) hex += s[this.p];
      this.p += 1;
    }
    this.p += 1;
    if (hex.length % 2 === 1) hex += '0';
    let out = '';
    for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    return new PdfString(out);
  }
}

/** Reads one object (with `n g R` references). `undefined` at a stray keyword or the end. */
function readObject(lx: Lexer, first: Token = lx.next(), depth = 0): Obj | undefined {
  if (depth > 60) throw new PdfTextError('corrupt', 'Object nested too deeply');
  if (first === undefined) return undefined;
  if (first === '[') {
    const arr: Obj[] = [];
    for (;;) {
      const t = lx.next();
      if (t === undefined || t === ']') return arr;
      const value = readObject(lx, t, depth + 1);
      if (value !== undefined && !(value instanceof Operator)) arr.push(value);
    }
  }
  if (first === '<<') {
    const dict: Dict = new Map();
    for (;;) {
      const key = lx.next();
      if (key === undefined || key === '>>') return dict;
      if (!(key instanceof Name)) continue;
      const t = lx.next();
      if (t === '>>' || t === undefined) return dict;
      const value = readObject(lx, t, depth + 1);
      if (value !== undefined && !(value instanceof Operator)) dict.set(key.name, value);
    }
  }
  if (first === ']' || first === '>>') return undefined;
  if (typeof first === 'number' && Number.isInteger(first) && first >= 0) {
    const save = lx.p;
    const gen = lx.next();
    if (typeof gen === 'number' && Number.isInteger(gen)) {
      const r = lx.next();
      if (r instanceof Operator && r.op === 'R') return new Ref(first);
    }
    lx.p = save;
  }
  return first;
}

// ---------------------------------------------------------------------------
// Document: object table found by scanning (works with damaged or updated files)

const OBJ_RE = /(\d+)\s+(\d+)\s+obj\b/g;

function latin1(bytes: Uint8Array): string {
  const CHUNK = 8192;
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return out;
}

class PdfDocument {
  readonly bytes: Uint8Array;
  readonly src: string;
  private readonly objects = new Map<number, Obj>();
  private readonly trailers: Dict[] = [];
  private readonly decoded = new Map<Stream, Uint8Array | null>();
  private inflated = 0;
  /** Remaining ToUnicode entries for the whole document. */
  readonly toUnicodeBudget = { left: MAX_TOUNICODE_ENTRIES };

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.src = latin1(bytes);
    this.scan();
    this.expandObjectStreams();
  }

  private scan(): void {
    const { src } = this;
    OBJ_RE.lastIndex = 0;
    for (;;) {
      const m = OBJ_RE.exec(src);
      if (!m) break;
      const num = Number(m[1]);
      const lx = new Lexer(src, OBJ_RE.lastIndex);
      let obj: Obj | undefined;
      try {
        obj = readObject(lx);
      } catch {
        continue;
      }
      if (obj === undefined) continue;
      let end = lx.p;
      if (isDict(obj)) {
        lx.skipSpace();
        if (src.startsWith('stream', lx.p)) {
          let start = lx.p + 6;
          if (src[start] === '\r' && src[start + 1] === '\n') start += 2;
          else if (src[start] === '\n' || src[start] === '\r') start += 1;
          const stream = new Stream(obj, start, this.streamEnd(obj, start));
          obj = stream;
          end = stream.end;
        }
      }
      this.objects.set(num, obj);
      OBJ_RE.lastIndex = Math.max(OBJ_RE.lastIndex, end);
    }
    const trailerRe = /trailer\s*<</g;
    for (;;) {
      const m = trailerRe.exec(src);
      if (!m) break;
      const t = readObject(new Lexer(src, m.index + 7));
      if (isDict(t)) this.trailers.push(t);
    }
  }

  private streamEnd(dict: Dict, start: number): number {
    const { src } = this;
    const length = dict.get('Length');
    if (typeof length === 'number' && length >= 0 && start + length <= src.length) {
      const tail = src.slice(start + length, start + length + 12);
      if (/^\s*endstream/.test(tail)) return start + length;
    }
    const found = src.indexOf('endstream', start);
    let end = found === -1 ? src.length : found;
    if (src[end - 1] === '\n') end -= 1;
    if (src[end - 1] === '\r') end -= 1;
    return end;
  }

  private expandObjectStreams(): void {
    const containers: Stream[] = [];
    for (const obj of this.objects.values()) {
      if (obj instanceof Stream) {
        if (isName(obj.dict.get('Type'), 'ObjStm')) containers.push(obj);
        else if (isName(obj.dict.get('Type'), 'XRef')) this.trailers.push(obj.dict);
      }
    }
    for (const container of containers) {
      const data = this.streamData(container);
      const count = this.resolve(container.dict.get('N'));
      const first = this.resolve(container.dict.get('First'));
      if (!data || typeof count !== 'number' || typeof first !== 'number') continue;
      const text = latin1(data);
      const header = new Lexer(text, 0);
      const entries: [number, number][] = [];
      for (let i = 0; i < count; i += 1) {
        const n = header.next();
        const off = header.next();
        if (typeof n !== 'number' || typeof off !== 'number') break;
        entries.push([n, off]);
      }
      for (const [n, off] of entries) {
        if (this.objects.has(n)) continue;
        try {
          const obj = readObject(new Lexer(text, first + off));
          if (obj !== undefined && !(obj instanceof Operator)) this.objects.set(n, obj);
        } catch {
          // A damaged compressed object only loses itself.
        }
      }
    }
  }

  resolve(o: Obj | undefined): Obj | undefined {
    let cur = o;
    for (let i = 0; i < 20 && cur instanceof Ref; i += 1) cur = this.objects.get(cur.num);
    return cur instanceof Ref ? undefined : cur;
  }

  dictOf(o: Obj | undefined): Dict | undefined {
    const r = this.resolve(o);
    if (isDict(r)) return r;
    return r instanceof Stream ? r.dict : undefined;
  }

  get(dict: Dict | undefined, key: string): Obj | undefined {
    return dict ? this.resolve(dict.get(key)) : undefined;
  }

  number(o: Obj | undefined): number | undefined {
    const r = this.resolve(o);
    return typeof r === 'number' ? r : undefined;
  }

  /** Last trailer that names a Root, else the first Catalog found. */
  catalog(): Dict | undefined {
    for (let i = this.trailers.length - 1; i >= 0; i -= 1) {
      if (this.trailers[i].has('Encrypt')) throw new PdfTextError('encrypted', 'The PDF is encrypted');
    }
    for (let i = this.trailers.length - 1; i >= 0; i -= 1) {
      const root = this.dictOf(this.trailers[i].get('Root'));
      if (root) return root;
    }
    for (const obj of this.objects.values()) {
      if (isDict(obj) && isName(obj.get('Type'), 'Catalog')) return obj;
    }
    return undefined;
  }

  /** Inflates in small steps (fflate cannot pause inside one push) and refuses to go past the document budget. */
  private inflate(data: Uint8Array): Uint8Array {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const z = new Unzlib((chunk) => {
      this.inflated += chunk.length;
      if (this.inflated > MAX_INFLATED_BYTES) throw new PdfTextError('corrupt', 'The PDF inflates to too much data');
      chunks.push(chunk);
      size += chunk.length;
    });
    for (let i = 0; ; i += INFLATE_CHUNK) {
      const final = i + INFLATE_CHUNK >= data.length;
      z.push(data.subarray(i, i + INFLATE_CHUNK), final);
      if (final) break;
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }

  /** Decoded bytes of a stream, `null` when a filter is not supported. */
  streamData(stream: Stream): Uint8Array | null {
    const cached = this.decoded.get(stream);
    if (cached !== undefined) return cached;
    let data: Uint8Array | null = this.bytes.subarray(stream.start, stream.end);
    const filter = this.resolve(stream.dict.get('Filter'));
    const filters = Array.isArray(filter) ? filter.map((f) => this.resolve(f)) : filter === undefined ? [] : [filter];
    const parmsRaw = this.resolve(stream.dict.get('DecodeParms'));
    const parms = Array.isArray(parmsRaw) ? parmsRaw.map((p) => this.dictOf(p)) : [this.dictOf(parmsRaw)];
    for (let i = 0; i < filters.length && data; i += 1) {
      const f = filters[i];
      const predictor = this.number(parms[i]?.get('Predictor')) ?? 1;
      if (isName(f) && (f.name === 'FlateDecode' || f.name === 'Fl') && predictor === 1) {
        try {
          data = this.inflate(data);
        } catch (e) {
          if (e instanceof PdfTextError) throw e;
          data = null;
        }
      } else data = null;
    }
    this.decoded.set(stream, data);
    return data;
  }

  /** Page dictionaries with inherited Resources and MediaBox. */
  pages(): { dict: Dict; resources: Dict | undefined; mediaBox: number[] }[] {
    const root = this.catalog();
    const top = this.dictOf(root?.get('Pages'));
    if (!top) throw new PdfTextError('corrupt', 'No page tree');
    const out: { dict: Dict; resources: Dict | undefined; mediaBox: number[] }[] = [];
    const seen = new Set<Dict>();
    const walk = (node: Dict, resources: Dict | undefined, mediaBox: number[] | undefined): void => {
      if (seen.has(node) || out.length > 500) return;
      seen.add(node);
      const res = this.dictOf(node.get('Resources')) ?? resources;
      const boxRaw = this.get(node, 'MediaBox');
      const box =
        Array.isArray(boxRaw) && boxRaw.length >= 4
          ? boxRaw.slice(0, 4).map((v) => this.number(v) ?? 0)
          : mediaBox;
      const kids = this.get(node, 'Kids');
      if (Array.isArray(kids) && !isName(node.get('Type'), 'Page')) {
        for (const kid of kids) {
          const d = this.dictOf(kid);
          if (d) walk(d, res, box);
        }
      } else out.push({ dict: node, resources: res, mediaBox: box ?? [0, 0, 612, 792] });
    };
    walk(top, undefined, undefined);
    return out;
  }
}

// ---------------------------------------------------------------------------
// Fonts

interface FontInfo {
  /** Bytes per character code in strings. */
  codeBytes: 1 | 2;
  toUnicode: Map<number, string> | null;
  /** Glyph widths in 1/1000 em, by code. */
  widths: Map<number, number>;
  defaultWidth: number;
  /** True when codes cannot be turned into text (Type0 without ToUnicode). */
  unreadable: boolean;
}

/** Windows-1252 characters of 0x80–0x9F; the rest of the range is Latin-1. */
const WIN_ANSI_HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

function hexToUtf16(hex: string): string {
  let out = '';
  for (let i = 0; i + 3 < hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  if (hex.length <= 2) out = String.fromCharCode(parseInt(hex, 16));
  return out;
}

const CMAP_BLOCK_RE = /begin(bfchar|bfrange|codespacerange)([\s\S]*?)end\1/g;
const HEX_RE = /<([0-9a-fA-F\s]*)>/g;

function parseToUnicode(text: string, budget: { left: number }): { map: Map<number, string>; codeBytes: 1 | 2 } {
  const spend = (n: number): void => {
    budget.left -= n;
    if (budget.left < 0) throw new PdfTextError('corrupt', 'The PDF font maps are too large');
  };
  const map = new Map<number, string>();
  let codeBytes: 1 | 2 = 2;
  CMAP_BLOCK_RE.lastIndex = 0;
  for (;;) {
    const block = CMAP_BLOCK_RE.exec(text);
    if (!block) break;
    const kind = block[1];
    const body = block[2];
    if (kind === 'codespacerange') {
      const first = /<([0-9a-fA-F]+)>/.exec(body);
      if (first) codeBytes = first[1].length <= 2 ? 1 : 2;
    } else if (kind === 'bfchar') {
      const hexes = [...body.matchAll(HEX_RE)].map((h) => h[1].replace(/\s/g, ''));
      spend(hexes.length >> 1);
      for (let i = 0; i + 1 < hexes.length; i += 2) map.set(parseInt(hexes[i], 16), hexToUtf16(hexes[i + 1]));
    } else {
      // <lo> <hi> <dst>   or   <lo> <hi> [<d1> <d2> ...]
      const lineRe = /<([0-9a-fA-F\s]+)>\s*<([0-9a-fA-F\s]+)>\s*(\[[^\]]*\]|<[0-9a-fA-F\s]*>)/g;
      for (;;) {
        const r = lineRe.exec(body);
        if (!r) break;
        const lo = parseInt(r[1].replace(/\s/g, ''), 16);
        const hi = Math.min(parseInt(r[2].replace(/\s/g, ''), 16), lo + 0xffff);
        spend(Math.max(0, hi - lo + 1));
        if (r[3].startsWith('[')) {
          const dsts = [...r[3].matchAll(HEX_RE)].map((h) => h[1].replace(/\s/g, ''));
          for (let c = lo; c <= hi && c - lo < dsts.length; c += 1) map.set(c, hexToUtf16(dsts[c - lo]));
        } else {
          const dst = hexToUtf16(r[3].slice(1, -1).replace(/\s/g, ''));
          const head = dst.slice(0, -1);
          const last = dst.charCodeAt(dst.length - 1);
          for (let c = lo; c <= hi; c += 1) map.set(c, head + String.fromCharCode(last + (c - lo)));
        }
      }
    }
  }
  return { map, codeBytes };
}

function loadFont(doc: PdfDocument, fontDict: Dict): FontInfo {
  const subtype = doc.get(fontDict, 'Subtype');
  const isType0 = isName(subtype, 'Type0');
  const widths = new Map<number, number>();
  let defaultWidth = 1000;
  let descendant: Dict | undefined;
  if (isType0) {
    const kids = doc.get(fontDict, 'DescendantFonts');
    descendant = doc.dictOf(Array.isArray(kids) ? kids[0] : kids);
    defaultWidth = doc.number(descendant?.get('DW')) ?? 1000;
    const w = doc.get(descendant, 'W');
    if (Array.isArray(w)) {
      for (let i = 0; i < w.length; ) {
        const c1 = doc.number(w[i]);
        const second = doc.resolve(w[i + 1]);
        if (c1 === undefined) break;
        if (Array.isArray(second)) {
          second.forEach((v, k) => widths.set(c1 + k, doc.number(v) ?? defaultWidth));
          i += 2;
        } else {
          const c2 = typeof second === 'number' ? second : c1;
          const width = doc.number(w[i + 2]) ?? defaultWidth;
          for (let c = c1; c <= Math.min(c2, c1 + 0xffff); c += 1) widths.set(c, width);
          i += 3;
        }
      }
    }
  } else {
    const first = doc.number(fontDict.get('FirstChar')) ?? 0;
    const list = doc.get(fontDict, 'Widths');
    if (Array.isArray(list)) list.forEach((v, k) => widths.set(first + k, doc.number(v) ?? 0));
    const descriptor = doc.dictOf(fontDict.get('FontDescriptor'));
    defaultWidth = doc.number(descriptor?.get('MissingWidth')) ?? 500;
  }

  let toUnicode: Map<number, string> | null = null;
  let codeBytes: 1 | 2 = isType0 ? 2 : 1;
  const tu = doc.resolve(fontDict.get('ToUnicode'));
  if (tu instanceof Stream) {
    const data = doc.streamData(tu);
    if (data) {
      const parsed = parseToUnicode(latin1(data), doc.toUnicodeBudget);
      toUnicode = parsed.map;
      if (isType0) codeBytes = parsed.codeBytes;
    }
  }
  return { codeBytes, toUnicode, widths, defaultWidth, unreadable: isType0 && toUnicode === null };
}

function decodeChar(font: FontInfo, code: number): string {
  const mapped = font.toUnicode?.get(code);
  if (mapped !== undefined) return mapped;
  if (font.unreadable) return '';
  if (code >= 0x80 && code <= 0x9f) return WIN_ANSI_HIGH[code - 0x80];
  return String.fromCharCode(code);
}

// ---------------------------------------------------------------------------
// Content streams

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** `m1` applied first, then `m2` (PDF order: m1 × m2). */
function multiply(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5],
  ];
}

const NBSP_RE = /[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g;

interface GraphicsState {
  ctm: Matrix;
  font: FontInfo | null;
  fontKey: string | null;
  fontSize: number;
  charSpace: number;
  wordSpace: number;
  hScale: number;
  leading: number;
  fill: [number, number, number];
}

interface OpenItem {
  str: string;
  x: number;
  y: number;
  fontSize: number;
  /** Expected origin of the next glyph. */
  endX: number;
}

class PageReader {
  readonly items: PdfTextItem[] = [];
  readonly fills: PdfFill[] = [];
  skippedGlyphs = 0;
  private gs: GraphicsState = {
    ctm: IDENTITY,
    font: null,
    fontKey: null,
    fontSize: 0,
    charSpace: 0,
    wordSpace: 0,
    hScale: 1,
    leading: 0,
    fill: [0, 0, 0],
  };
  private path: [number, number][] = [];
  private stack: GraphicsState[] = [];
  private tm: Matrix = IDENTITY;
  private tlm: Matrix = IDENTITY;
  private open: OpenItem | null = null;
  /** First glyph of a BT block: it only joins the open run when it touches it (no space between). */
  private blockStart = false;
  private readonly fontCache = new Map<Dict, FontInfo>();
  private readonly doc: PdfDocument;
  private readonly top: number;
  private readonly left: number;

  constructor(doc: PdfDocument, mediaBox: number[]) {
    this.doc = doc;
    this.left = mediaBox[0];
    this.top = mediaBox[3];
  }

  run(content: string, resources: Dict | undefined, depth = 0): void {
    const lx = new Lexer(content);
    let operands: Obj[] = [];
    for (let guard = 0; guard < 5_000_000; guard += 1) {
      const t = lx.next();
      if (t === undefined) break;
      if (t instanceof Operator) {
        if (t.op === 'BI') {
          this.skipInlineImage(lx);
        } else this.operator(t.op, operands, resources, depth);
        operands = [];
        continue;
      }
      const value = readObject(lx, t);
      if (value !== undefined) operands.push(value);
      if (operands.length > 512) operands = operands.slice(-64);
    }
    this.flush();
  }

  private skipInlineImage(lx: Lexer): void {
    const m = /\sID\s/g;
    m.lastIndex = lx.p;
    const id = m.exec(lx.s);
    if (!id) {
      lx.p = lx.s.length;
      return;
    }
    const ei = /\sEI(?=\s|$)/g;
    ei.lastIndex = id.index + id[0].length;
    const end = ei.exec(lx.s);
    lx.p = end ? end.index + end[0].length : lx.s.length;
  }

  private num(operands: Obj[], i: number): number {
    const v = operands[i];
    return typeof v === 'number' ? v : 0;
  }

  private operator(op: string, a: Obj[], resources: Dict | undefined, depth: number): void {
    const gs = this.gs;
    switch (op) {
      case 'q':
        this.stack.push({ ...gs });
        break;
      case 'Q': {
        const prev = this.stack.pop();
        if (prev) this.gs = prev;
        break;
      }
      case 'cm':
        gs.ctm = multiply([this.num(a, 0), this.num(a, 1), this.num(a, 2), this.num(a, 3), this.num(a, 4), this.num(a, 5)], gs.ctm);
        break;
      case 'BT':
        this.blockStart = true;
        this.tm = IDENTITY;
        this.tlm = IDENTITY;
        break;
      case 'Tf': {
        const key = a[0] instanceof Name ? a[0].name : null;
        const size = this.num(a, 1);
        if (key !== this.gs.fontKey || size !== this.gs.fontSize) this.flush();
        this.gs.fontKey = key;
        this.gs.fontSize = size;
        this.gs.font = key ? this.fontFor(resources, key) : null;
        break;
      }
      case 'Tc':
        gs.charSpace = this.num(a, 0);
        break;
      case 'Tw':
        gs.wordSpace = this.num(a, 0);
        break;
      case 'Tz':
        gs.hScale = this.num(a, 0) / 100;
        break;
      case 'TL':
        gs.leading = this.num(a, 0);
        break;
      case 'Td':
        this.moveLine(this.num(a, 0), this.num(a, 1));
        break;
      case 'TD':
        gs.leading = -this.num(a, 1);
        this.moveLine(this.num(a, 0), this.num(a, 1));
        break;
      case 'T*':
        this.moveLine(0, -gs.leading);
        break;
      case 'Tm':
        this.tlm = [this.num(a, 0), this.num(a, 1), this.num(a, 2), this.num(a, 3), this.num(a, 4), this.num(a, 5)];
        this.tm = this.tlm;
        break;
      case 'Tj':
        this.show(a[0]);
        break;
      case "'":
        this.moveLine(0, -gs.leading);
        this.show(a[0]);
        break;
      case '"':
        gs.wordSpace = this.num(a, 0);
        gs.charSpace = this.num(a, 1);
        this.moveLine(0, -gs.leading);
        this.show(a[2]);
        break;
      case 'TJ': {
        const list = a[0];
        if (!Array.isArray(list)) break;
        for (const part of list) {
          if (typeof part === 'number') this.advance((-part / 1000) * gs.fontSize * gs.hScale);
          else this.show(part);
        }
        break;
      }
      case 'Do':
        this.form(a[0], resources, depth);
        break;
      case 'rg':
        gs.fill = [this.num(a, 0), this.num(a, 1), this.num(a, 2)];
        break;
      case 'g':
        gs.fill = [this.num(a, 0), this.num(a, 0), this.num(a, 0)];
        break;
      case 'sc':
      case 'scn':
        if (a.length === 3) gs.fill = [this.num(a, 0), this.num(a, 1), this.num(a, 2)];
        break;
      case 'm':
      case 'l':
        this.point(this.num(a, 0), this.num(a, 1));
        break;
      case 'c':
        this.point(this.num(a, 0), this.num(a, 1));
        this.point(this.num(a, 2), this.num(a, 3));
        this.point(this.num(a, 4), this.num(a, 5));
        break;
      case 'v':
      case 'y':
        this.point(this.num(a, 0), this.num(a, 1));
        this.point(this.num(a, 2), this.num(a, 3));
        break;
      case 're': {
        const [x, y, w, h] = [this.num(a, 0), this.num(a, 1), this.num(a, 2), this.num(a, 3)];
        this.point(x, y);
        this.point(x + w, y + h);
        break;
      }
      case 'f':
      case 'F':
      case 'f*':
      case 'B':
      case 'B*':
      case 'b':
      case 'b*':
        this.paintFill();
        break;
      case 'n':
      case 'S':
      case 's':
        this.path = [];
        break;
      default:
        break;
    }
  }

  private point(x: number, y: number): void {
    const m = this.gs.ctm;
    this.path.push([m[0] * x + m[2] * y + m[4] - this.left, this.top - (m[1] * x + m[3] * y + m[5])]);
    if (this.path.length > 20_000) this.path = this.path.slice(-100);
  }

  /** Records the filled path when its colour is saturated (checkbox accent colour). */
  private paintFill(): void {
    const path = this.path;
    this.path = [];
    const [r, g, b] = this.gs.fill;
    if (path.length === 0 || Math.max(r, g, b) - Math.min(r, g, b) < 0.25) return;
    let [x0, y0] = path[0];
    let [x1, y1] = path[0];
    for (const [px, py] of path) {
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
    }
    this.fills.push({
      x: round(x0),
      y: round(y0),
      width: round(x1 - x0),
      height: round(y1 - y0),
      rgb: [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)],
    });
  }

  private moveLine(tx: number, ty: number): void {
    this.tlm = multiply([1, 0, 0, 1, tx, ty], this.tlm);
    this.tm = this.tlm;
  }

  private advance(tx: number): void {
    this.tm = multiply([1, 0, 0, 1, tx, 0], this.tm);
  }

  private fontFor(resources: Dict | undefined, key: string): FontInfo | null {
    const fonts = this.doc.dictOf(resources?.get('Font'));
    const fontDict = this.doc.dictOf(fonts?.get(key));
    if (!fontDict) return null;
    let info = this.fontCache.get(fontDict);
    if (!info) {
      info = loadFont(this.doc, fontDict);
      this.fontCache.set(fontDict, info);
    }
    return info;
  }

  private form(nameObj: Obj | undefined, resources: Dict | undefined, depth: number): void {
    if (!(nameObj instanceof Name) || depth >= 6) return;
    const xobjects = this.doc.dictOf(resources?.get('XObject'));
    const xo = this.doc.resolve(xobjects?.get(nameObj.name));
    if (!(xo instanceof Stream) || !isName(xo.dict.get('Subtype'), 'Form')) return;
    const data = this.doc.streamData(xo);
    if (!data) return;
    this.flush();
    const saved = { ...this.gs };
    const savedTm = this.tm;
    const savedTlm = this.tlm;
    const matrix = this.doc.get(xo.dict, 'Matrix');
    if (Array.isArray(matrix) && matrix.length >= 6) {
      const m = matrix.slice(0, 6).map((v) => this.doc.number(v) ?? 0) as Matrix;
      this.gs.ctm = multiply(m, this.gs.ctm);
    }
    this.run(latin1(data), this.doc.dictOf(xo.dict.get('Resources')) ?? resources, depth + 1);
    this.gs = saved;
    this.tm = savedTm;
    this.tlm = savedTlm;
  }

  private show(value: Obj | undefined): void {
    const { gs } = this;
    if (!(value instanceof PdfString) || !gs.font) return;
    const font = gs.font;
    const bytes = value.bytes;
    for (let i = 0; i < bytes.length; i += font.codeBytes) {
      const code = font.codeBytes === 2 ? bytes.charCodeAt(i) * 256 + (bytes.charCodeAt(i + 1) || 0) : bytes.charCodeAt(i);
      const width = font.widths.get(code) ?? font.defaultWidth;
      const spacing = gs.charSpace + (code === 32 && font.codeBytes === 1 ? gs.wordSpace : 0);
      const advance = ((width / 1000) * gs.fontSize + spacing) * gs.hScale;
      const ch = decodeChar(font, code);
      if (ch === '') this.skippedGlyphs += 1;
      else {
        const m = multiply(this.tm, gs.ctm);
        this.addGlyph(
          ch,
          m[4] - this.left,
          this.top - m[5],
          gs.fontSize * Math.hypot(m[2], m[3]),
          advance * Math.hypot(m[0], m[1]),
        );
      }
      this.advance(advance);
    }
  }

  /**
   * Appends a glyph to the current run, or starts a new one when it is on
   * another line, in another size, or far from where the previous glyph ended
   * (another column). A small gap with no space glyph becomes a space.
   */
  private addGlyph(ch: string, x: number, y: number, fontSize: number, advance: number): void {
    const open = this.open;
    const strict = this.blockStart;
    this.blockStart = false;
    if (open) {
      const gap = x - open.endX;
      const sameLine = Math.abs(y - open.y) <= Math.max(0.5, open.fontSize * 0.2);
      if (!sameLine || gap > open.fontSize * (strict ? 0.15 : 3) || gap < -open.fontSize * 1.5 || Math.abs(fontSize - open.fontSize) > 0.01) {
        this.flush();
      } else if (gap > open.fontSize * 0.15 && !open.str.endsWith(' ') && ch !== ' ') {
        open.str += ' ';
      }
    }
    if (!this.open) {
      // A run never starts with a space: its position is that of its first visible glyph.
      if (ch.trim() === '' || ch === '\u200b') return;
      this.open = { str: '', x, y, fontSize, endX: x };
    }
    this.open.str += ch;
    this.open.endX = x + advance;
  }

  private flush(): void {
    const open = this.open;
    this.open = null;
    if (!open) return;
    const str = open.str.replace(NBSP_RE, ' ').replace(/\s+$/, '');
    if (str.trim() === '') return;
    this.items.push({
      str,
      x: round(open.x),
      y: round(open.y),
      fontSize: round(open.fontSize),
      width: round(Math.max(0, open.endX - open.x)),
    });
  }
}

const round = (v: number): number => Math.round(v * 100) / 100;

// ---------------------------------------------------------------------------
// Public API

/**
 * Text of every page, with the position of each run. Synchronous and
 * CPU-bound (tens of milliseconds for an AideDD sheet); call it after the
 * loading state has been painted.
 */
export function extractPdfText(bytes: Uint8Array): PdfPageText[] {
  if (latin1(bytes.subarray(0, 1024)).indexOf('%PDF-') === -1) {
    throw new PdfTextError('not_pdf', 'The file is not a PDF');
  }
  const doc = new PdfDocument(bytes);
  const pages = doc.pages();
  if (pages.length === 0) throw new PdfTextError('corrupt', 'The PDF has no page');
  const result: PdfPageText[] = [];
  let skipped = 0;
  let undecodable = false;
  pages.forEach((page, index) => {
    const reader = new PageReader(doc, page.mediaBox);
    const contents = doc.get(page.dict, 'Contents');
    const streams = Array.isArray(contents) ? contents.map((c) => doc.resolve(c)) : [contents];
    const parts: string[] = [];
    for (const stream of streams) {
      if (!(stream instanceof Stream)) continue;
      const data = doc.streamData(stream);
      if (data) parts.push(latin1(data));
      else undecodable = true;
    }
    reader.run(parts.join('\n'), page.resources);
    skipped += reader.skippedGlyphs;
    result.push({
      page: index + 1,
      width: round(page.mediaBox[2] - page.mediaBox[0]),
      height: round(page.mediaBox[3] - page.mediaBox[1]),
      items: reader.items,
      fills: reader.fills,
    });
  });
  if (result.every((p) => p.items.length === 0)) {
    if (undecodable) throw new PdfTextError('unsupported', 'The PDF uses a compression this reader does not support');
    if (skipped > 0) throw new PdfTextError('unsupported', 'The PDF fonts have no text mapping');
    throw new PdfTextError('no_text', 'The PDF has no text (scanned document?)');
  }
  return result;
}
