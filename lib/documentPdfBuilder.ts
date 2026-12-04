import { PDFDocument } from 'pdf-lib';

const A4_PORTRAIT_PT: [number, number] = [595.28, 841.89];
const A4_LANDSCAPE_PT: [number, number] = [841.89, 595.28];

// 150 DPI canvas dimensions matching A4 ratio (crisp print text + compact upload size)
const CANVAS_W_PORTRAIT = 1240;
const CANVAS_H_PORTRAIT = 1754;
const CANVAS_W_LANDSCAPE = 1754;
const CANVAS_H_LANDSCAPE = 1240;

const MARGIN_X = 84;
const MARGIN_Y = 84;

export interface ConvertedPdfResult {
  blob: Blob;
  pageCount: number;
  fileName: string;
}

type BlockItem =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string; bold?: boolean; italic?: boolean; mono?: boolean; indent?: number }
  | { type: 'bullet'; text: string; marker: string; indent?: number }
  | { type: 'divider' }
  | { type: 'table'; rows: string[][] }
  | { type: 'image'; src: string };

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.9): Uint8Array {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.split(',')[1];
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function createA4Canvas(landscape = false): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
} {
  const width = landscape ? CANVAS_W_LANDSCAPE : CANVAS_W_PORTRAIT;
  const height = landscape ? CANVAS_H_LANDSCAPE : CANVAS_H_PORTRAIT;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser canvas unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx, width, height };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const allLines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      allLines.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let current = '';

    for (const token of words) {
      const candidate = current + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current.trim().length > 0) {
          allLines.push(current.trimEnd());
          current = token.trimStart();
        } else {
          // Break single extra-long word/URL by character
          let slice = '';
          for (const ch of token) {
            if (ctx.measureText(slice + ch).width > maxWidth && slice.length > 0) {
              allLines.push(slice);
              slice = ch;
            } else {
              slice += ch;
            }
          }
          current = slice;
        }
      }
    }
    if (current.trim().length > 0 || para.length === 0) {
      allLines.push(current.trimEnd());
    }
  }

  return allLines.length > 0 ? allLines : [''];
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load embedded document image'));
    img.src = src;
  });
}

async function buildPdfFromCanvases(
  canvases: HTMLCanvasElement[],
  landscape = false,
  fileName: string
): Promise<ConvertedPdfResult> {
  const pdfDoc = await PDFDocument.create();
  const pageDims = landscape ? A4_LANDSCAPE_PT : A4_PORTRAIT_PT;

  for (const c of canvases) {
    const page = pdfDoc.addPage(pageDims);
    const bytes = canvasToJpegBytes(c, 0.9);
    const jpg = await pdfDoc.embedJpg(bytes);
    page.drawImage(jpg, {
      x: 0,
      y: 0,
      width: pageDims[0],
      height: pageDims[1],
    });
  }

  const pdfBytes = await pdfDoc.save();
  return {
    blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
    pageCount: pdfDoc.getPageCount(),
    fileName,
  };
}

/**
 * Renders structured BlockItems (from Word DOCX, HTML, Markdown, or Text) cleanly
 * onto paginated A4 Canvas pages and packs them into an A4 PDF.
 */
async function renderBlocksToPdf(
  blocks: BlockItem[],
  outputFileName: string,
  headerLabel?: string
): Promise<ConvertedPdfResult> {
  const pages: HTMLCanvasElement[] = [];
  let pageState = createA4Canvas(false);
  let cursorY = MARGIN_Y;
  const contentWidth = pageState.width - MARGIN_X * 2;
  const bottomLimit = pageState.height - MARGIN_Y;

  const drawFooterPlaceholder: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [
    { canvas: pageState.canvas, ctx: pageState.ctx },
  ];

  const startNewPage = () => {
    pageState = createA4Canvas(false);
    drawFooterPlaceholder.push({ canvas: pageState.canvas, ctx: pageState.ctx });
    pages.push(pageState.canvas);
    cursorY = MARGIN_Y;
  };

  pages.push(pageState.canvas);

  if (headerLabel) {
    pageState.ctx.font = '600 18px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    pageState.ctx.fillStyle = '#64748b';
    pageState.ctx.fillText(headerLabel, MARGIN_X, cursorY - 26);
  }

  for (const block of blocks) {
    if (block.type === 'divider') {
      if (cursorY + 24 > bottomLimit) startNewPage();
      pageState.ctx.strokeStyle = '#d6d3d1';
      pageState.ctx.lineWidth = 1.5;
      pageState.ctx.beginPath();
      pageState.ctx.moveTo(MARGIN_X, cursorY + 8);
      pageState.ctx.lineTo(MARGIN_X + contentWidth, cursorY + 8);
      pageState.ctx.stroke();
      cursorY += 24;
      continue;
    }

    if (block.type === 'heading') {
      const fontSize = block.level === 1 ? 34 : block.level === 2 ? 28 : 24;
      const lineHeight = Math.round(fontSize * 1.35);
      const font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
      pageState.ctx.font = font;
      const lines = wrapTextLines(pageState.ctx, block.text, contentWidth);

      cursorY += block.level === 1 ? 14 : 10;
      for (const line of lines) {
        if (cursorY + lineHeight > bottomLimit) {
          startNewPage();
        }
        pageState.ctx.font = font;
        pageState.ctx.fillStyle = '#0f172a';
        pageState.ctx.fillText(line, MARGIN_X, cursorY + fontSize);
        cursorY += lineHeight;
      }
      cursorY += 8;
      continue;
    }

    if (block.type === 'paragraph' || block.type === 'bullet') {
      const isMono = block.type === 'paragraph' && Boolean(block.mono);
      const fontSize = isMono ? 19 : 22;
      const lineHeight = Math.round(fontSize * 1.48);
      const fontFamily = isMono
        ? '"Courier New", Courier, monospace'
        : 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
      const weight = block.type === 'paragraph' && block.bold ? '700' : '400';
      const style = block.type === 'paragraph' && block.italic ? 'italic' : 'normal';
      const font = `${style} ${weight} ${fontSize}px ${fontFamily}`;

      const indentPx = (block.indent || 0) + (block.type === 'bullet' ? 32 : 0);
      const usableW = Math.max(200, contentWidth - indentPx);

      pageState.ctx.font = font;
      const lines = wrapTextLines(pageState.ctx, block.text, usableW);

      for (let i = 0; i < lines.length; i++) {
        if (cursorY + lineHeight > bottomLimit) {
          startNewPage();
        }
        pageState.ctx.font = font;
        pageState.ctx.fillStyle = isMono ? '#1e293b' : '#1c1917';
        if (i === 0 && block.type === 'bullet') {
          pageState.ctx.fillText(block.marker, MARGIN_X + (block.indent || 0), cursorY + fontSize);
        }
        pageState.ctx.fillText(lines[i], MARGIN_X + indentPx, cursorY + fontSize);
        cursorY += lineHeight;
      }
      cursorY += block.type === 'bullet' ? 6 : 10;
      continue;
    }

    if (block.type === 'image') {
      try {
        const img = await loadImageElement(block.src);
        const maxImgW = contentWidth;
        const maxImgH = bottomLimit - MARGIN_Y - 20;
        const scale = Math.min(1, maxImgW / img.naturalWidth, maxImgH / img.naturalHeight);
        const drawW = Math.round(img.naturalWidth * scale);
        const drawH = Math.round(img.naturalHeight * scale);

        if (cursorY + drawH > bottomLimit) {
          startNewPage();
        }
        pageState.ctx.drawImage(img, MARGIN_X, cursorY, drawW, drawH);
        cursorY += drawH + 16;
      } catch {
        // Ignore broken inline images gracefully
      }
      continue;
    }

    if (block.type === 'table' && block.rows.length > 0) {
      const colCount = Math.max(1, ...block.rows.map((r) => r.length));
      const colW = contentWidth / colCount;
      const cellPadX = 10;
      const cellPadY = 8;
      const fontSize = colCount > 5 ? 16 : 19;
      const lineHeight = Math.round(fontSize * 1.35);

      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const row = block.rows[rIdx];
        const isHeader = rIdx === 0;
        const font = `${isHeader ? '700' : '400'} ${fontSize}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
        pageState.ctx.font = font;

        const cellLines: string[][] = [];
        let maxLines = 1;
        for (let c = 0; c < colCount; c++) {
          const val = String(row[c] ?? '');
          const wrapped = wrapTextLines(pageState.ctx, val, Math.max(40, colW - cellPadX * 2));
          cellLines.push(wrapped);
          if (wrapped.length > maxLines) maxLines = wrapped.length;
        }
        const rowH = maxLines * lineHeight + cellPadY * 2;

        if (cursorY + rowH > bottomLimit) {
          startNewPage();
        }

        // Row background
        if (isHeader) {
          pageState.ctx.fillStyle = '#f1f5f9';
          pageState.ctx.fillRect(MARGIN_X, cursorY, contentWidth, rowH);
        } else if (rIdx % 2 === 1) {
          pageState.ctx.fillStyle = '#fafaf9';
          pageState.ctx.fillRect(MARGIN_X, cursorY, contentWidth, rowH);
        }

        // Cell borders & text
        pageState.ctx.strokeStyle = '#cbd5e1';
        pageState.ctx.lineWidth = 1;
        pageState.ctx.font = font;
        pageState.ctx.fillStyle = '#0f172a';

        for (let c = 0; c < colCount; c++) {
          const x = MARGIN_X + c * colW;
          pageState.ctx.strokeRect(x, cursorY, colW, rowH);
          const lines = cellLines[c];
          for (let li = 0; li < lines.length; li++) {
            pageState.ctx.fillText(
              lines[li],
              x + cellPadX,
              cursorY + cellPadY + fontSize + li * lineHeight
            );
          }
        }
        cursorY += rowH;
      }
      cursorY += 16;
    }
  }

  // Stamp subtle page numbering in bottom right
  for (let i = 0; i < drawFooterPlaceholder.length; i++) {
    const { canvas, ctx } = drawFooterPlaceholder[i];
    ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#94a3b8';
    const footer = `Page ${i + 1} of ${drawFooterPlaceholder.length}`;
    const fw = ctx.measureText(footer).width;
    ctx.fillText(footer, canvas.width - MARGIN_X - fw, canvas.height - 36);
  }

  return buildPdfFromCanvases(pages, false, outputFileName);
}

function htmlStringToBlocks(html: string): BlockItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks: BlockItem[] = [];

  const walk = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style') return;

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const txt = (node.textContent || '').trim();
      if (txt) {
        const level = tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3;
        blocks.push({ type: 'heading', level, text: txt });
      }
      return;
    }

    if (tag === 'hr') {
      blocks.push({ type: 'divider' });
      return;
    }

    if (tag === 'img') {
      const src = node.getAttribute('src');
      if (src) blocks.push({ type: 'image', src });
      return;
    }

    if (tag === 'pre' || tag === 'code') {
      const txt = (node.textContent || '').trimEnd();
      if (txt) blocks.push({ type: 'paragraph', text: txt, mono: true, indent: 12 });
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      let idx = 1;
      Array.from(node.children).forEach((child) => {
        if (child.tagName.toLowerCase() === 'li') {
          const txt = (child.textContent || '').trim();
          if (txt) {
            blocks.push({
              type: 'bullet',
              text: txt,
              marker: tag === 'ol' ? `${idx++}.` : '•',
            });
          }
        }
      });
      return;
    }

    if (tag === 'table') {
      const rows: string[][] = [];
      node.querySelectorAll('tr').forEach((tr) => {
        const cells: string[] = [];
        tr.querySelectorAll('th, td').forEach((cell) => {
          cells.push((cell.textContent || '').replace(/\s+/g, ' ').trim());
        });
        if (cells.length > 0) rows.push(cells);
      });
      if (rows.length > 0) blocks.push({ type: 'table', rows });
      return;
    }

    if (tag === 'p' || tag === 'blockquote') {
      // Handle inline images inside paragraphs first
      const imgs = node.querySelectorAll('img');
      imgs.forEach((img) => {
        const src = img.getAttribute('src');
        if (src) blocks.push({ type: 'image', src });
      });
      const txt = (node.textContent || '').trim();
      if (txt) {
        const hasOnlyBold =
          node.children.length === 1 &&
          (node.children[0].tagName.toLowerCase() === 'strong' ||
            node.children[0].tagName.toLowerCase() === 'b');
        blocks.push({
          type: 'paragraph',
          text: txt,
          bold: hasOnlyBold,
          italic: tag === 'blockquote',
          indent: tag === 'blockquote' ? 20 : 0,
        });
      }
      return;
    }

    if (node.children.length > 0) {
      Array.from(node.children).forEach(walk);
    } else {
      const txt = (node.textContent || '').trim();
      if (txt) blocks.push({ type: 'paragraph', text: txt });
    }
  };

  Array.from(doc.body.children).forEach(walk);
  if (blocks.length === 0) {
    const fallbackText = (doc.body.textContent || '').trim();
    if (fallbackText) blocks.push({ type: 'paragraph', text: fallbackText });
  }
  return blocks;
}

function markdownToBlocks(md: string): BlockItem[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: BlockItem[] = [];
  let inCode = false;
  let codeBuf: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      if (inCode) {
        if (codeBuf.length > 0) {
          blocks.push({ type: 'paragraph', text: codeBuf.join('\n'), mono: true, indent: 12 });
        }
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(rawLine);
      continue;
    }
    if (/^---+$|^\*\*\*+$/.test(trimmed)) {
      blocks.push({ type: 'divider' });
    } else if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'heading', level: 3, text: trimmed.slice(4).trim() });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'heading', level: 2, text: trimmed.slice(3).trim() });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'heading', level: 1, text: trimmed.slice(2).trim() });
    } else if (/^[-*+]\s+/.test(trimmed)) {
      blocks.push({ type: 'bullet', marker: '•', text: trimmed.replace(/^[-*+]\s+/, '') });
    } else if (/^\d+\.\s+/.test(trimmed)) {
      const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
      if (match) blocks.push({ type: 'bullet', marker: match[1], text: match[2] });
    } else if (trimmed.length > 0) {
      blocks.push({ type: 'paragraph', text: rawLine.replace(/\*\*(.*?)\*\*/g, '$1') });
    }
  }
  if (codeBuf.length > 0) {
    blocks.push({ type: 'paragraph', text: codeBuf.join('\n'), mono: true, indent: 12 });
  }
  return blocks;
}

function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function stripRtfToPlainText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\line/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\{\\\*[^}]*\}/g, '')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function renderSheetsToPdf(
  sheets: Array<{ name: string; rows: string[][] }>,
  outputFileName: string
): Promise<ConvertedPdfResult> {
  const maxCols = Math.max(1, ...sheets.flatMap((s) => s.rows.map((r) => r.length)));
  const landscape = maxCols > 5;
  const pages: HTMLCanvasElement[] = [];

  for (const sheet of sheets) {
    if (sheet.rows.length === 0) continue;
    const colCount = Math.max(1, ...sheet.rows.map((r) => r.length));
    let pageState = createA4Canvas(landscape);
    pages.push(pageState.canvas);
    let cursorY = MARGIN_Y;
    const contentWidth = pageState.width - MARGIN_X * 2;
    const bottomLimit = pageState.height - MARGIN_Y;
    const colW = contentWidth / colCount;
    const fontSize = colCount > 8 ? 14 : colCount > 5 ? 16 : 18;
    const lineHeight = Math.round(fontSize * 1.35);
    const cellPadX = 8;
    const cellPadY = 7;

    // Sheet Title
    pageState.ctx.font = '700 24px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    pageState.ctx.fillStyle = '#0f172a';
    pageState.ctx.fillText(sheet.name || 'Sheet1', MARGIN_X, cursorY + 22);
    cursorY += 42;

    for (let rIdx = 0; rIdx < sheet.rows.length; rIdx++) {
      const row = sheet.rows[rIdx];
      const isHeader = rIdx === 0;
      const font = `${isHeader ? '700' : '400'} ${fontSize}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
      pageState.ctx.font = font;

      const wrappedCells: string[][] = [];
      let maxLines = 1;
      for (let c = 0; c < colCount; c++) {
        const val = String(row[c] ?? '');
        const lines = wrapTextLines(pageState.ctx, val, Math.max(28, colW - cellPadX * 2));
        wrappedCells.push(lines);
        if (lines.length > maxLines) maxLines = lines.length;
      }
      const rowH = maxLines * lineHeight + cellPadY * 2;

      if (cursorY + rowH > bottomLimit) {
        pageState = createA4Canvas(landscape);
        pages.push(pageState.canvas);
        cursorY = MARGIN_Y;
      }

      if (isHeader) {
        pageState.ctx.fillStyle = '#f1f5f9';
        pageState.ctx.fillRect(MARGIN_X, cursorY, contentWidth, rowH);
      } else if (rIdx % 2 === 1) {
        pageState.ctx.fillStyle = '#fafaf9';
        pageState.ctx.fillRect(MARGIN_X, cursorY, contentWidth, rowH);
      }

      pageState.ctx.strokeStyle = '#cbd5e1';
      pageState.ctx.lineWidth = 1;
      pageState.ctx.font = font;
      pageState.ctx.fillStyle = '#0f172a';

      for (let c = 0; c < colCount; c++) {
        const x = MARGIN_X + c * colW;
        pageState.ctx.strokeRect(x, cursorY, colW, rowH);
        const lines = wrappedCells[c];
        for (let li = 0; li < lines.length; li++) {
          pageState.ctx.fillText(
            lines[li],
            x + cellPadX,
            cursorY + cellPadY + fontSize + li * lineHeight
          );
        }
      }
      cursorY += rowH;
    }
  }

  if (pages.length === 0) {
    const blank = createA4Canvas(false);
    blank.ctx.font = '400 22px system-ui, sans-serif';
    blank.ctx.fillStyle = '#64748b';
    blank.ctx.fillText('(Empty Spreadsheet)', MARGIN_X, MARGIN_Y + 30);
    pages.push(blank.canvas);
  }

  return buildPdfFromCanvases(pages, landscape, outputFileName);
}

/**
 * Checks if a file is an image (including HEIC/HEIF) that belongs in the Scan/Collage Studio.
 */
export function isStudioImageFile(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  return (
    type.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|bmp|gif|svg|avif|heic|heif)$/i.test(lower)
  );
}

/**
 * Converts iPhone HEIC/HEIF files to standard JPEG File objects on-demand.
 */
export async function normalizeImageFileIfHeic(file: File): Promise<File> {
  const lower = (file.name || '').toLowerCase();
  const isHeic =
    lower.endsWith('.heic') ||
    lower.endsWith('.heif') ||
    file.type === 'image/heic' ||
    file.type === 'image/heif';

  if (!isHeic) return file;

  const heicModule = await import('heic2any');
  const heic2any = heicModule.default || (heicModule as unknown as (opts: unknown) => Promise<Blob | Blob[]>);
  const converted = await heic2any({
    blob: file,
    toType: 'image/jpeg',
    quality: 0.9,
  });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  return new File([blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), {
    type: 'image/jpeg',
  });
}

export const SUPPORTED_DOCUMENT_EXTENSIONS =
  '.pdf,.doc,.docx,.xlsx,.csv,.tsv,.txt,.md,.json,.log,.html,.htm,.rtf,.png,.jpg,.jpeg,.webp,.heic,.heif,.bmp,.gif,.svg,.avif';

export function isConvertibleDocumentFile(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  return /\.(docx|xlsx|csv|tsv|txt|md|markdown|json|log|html|htm|rtf)$/i.test(lower);
}

/**
 * Merges 1 or more PDF files cleanly in order into a single print-ready PDF.
 */
export async function mergePdfFilesToBlob(pdfFiles: File[]): Promise<ConvertedPdfResult> {
  if (pdfFiles.length === 1) {
    const file = pdfFiles[0];
    const arrayBuf = await file.arrayBuffer();
    let pageCount = 1;
    try {
      const doc = await PDFDocument.load(arrayBuf, { ignoreEncryption: true });
      pageCount = Math.max(1, doc.getPageCount());
    } catch {
      pageCount = 1;
    }
    return {
      blob: new Blob([arrayBuf], { type: 'application/pdf' }),
      pageCount,
      fileName: file.name,
    };
  }

  const mergedDoc = await PDFDocument.create();
  for (const file of pdfFiles) {
    const buf = await file.arrayBuffer();
    const srcDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const indices = srcDoc.getPageIndices();
    const copiedPages = await mergedDoc.copyPages(srcDoc, indices);
    copiedPages.forEach((p) => mergedDoc.addPage(p));
  }

  const outBytes = await mergedDoc.save();
  const base = pdfFiles[0].name.replace(/\.pdf$/i, '');
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    pageCount: Math.max(1, mergedDoc.getPageCount()),
    fileName: `${base}_merged_${pdfFiles.length}files.pdf`,
  };
}

/**
 * Converts DOCX, XLSX, CSV, TXT, MD, HTML, JSON, LOG, or RTF into a print-ready A4 PDF Blob.
 */
export async function convertDocumentFileToPdfBlob(file: File): Promise<ConvertedPdfResult> {
  const lower = (file.name || '').toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'Document';
  const outName = `${baseName}.pdf`;

  if (lower.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    const blocks = htmlStringToBlocks(result.value || '');
    return renderBlocksToPdf(blocks, outName);
  }

  if (lower.endsWith('.xlsx')) {
    const readXlsxMod = await import('read-excel-file/browser');
    const readXlsxFile = readXlsxMod.default;
    const rawSheets = await readXlsxFile(file, { getSheets: true } as never).catch(async () => {
      const rows = await readXlsxMod.readSheet(file);
      return [{ sheet: 'Sheet1', data: rows }];
    });

    const formattedSheets = (Array.isArray(rawSheets) ? rawSheets : []).map((s) => ({
      name: s.sheet || 'Sheet1',
      rows: (s.data || []).map((r) =>
        r.map((cell) => {
          if (cell === null || cell === undefined) return '';
          if (cell instanceof Date) return cell.toLocaleDateString();
          return String(cell);
        })
      ),
    }));
    return renderSheetsToPdf(formattedSheets, outName);
  }

  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    const rawText = await file.text();
    const delimiter = lower.endsWith('.tsv') ? '\t' : ',';
    const rows = parseDelimitedText(rawText, delimiter);
    return renderSheetsToPdf([{ name: baseName, rows }], outName);
  }

  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const html = await file.text();
    const blocks = htmlStringToBlocks(html);
    return renderBlocksToPdf(blocks, outName);
  }

  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    const md = await file.text();
    const blocks = markdownToBlocks(md);
    return renderBlocksToPdf(blocks, outName);
  }

  if (lower.endsWith('.json')) {
    const raw = await file.text();
    let pretty = raw;
    try {
      pretty = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      pretty = raw;
    }
    return renderBlocksToPdf([{ type: 'paragraph', text: pretty, mono: true }], outName, file.name);
  }

  if (lower.endsWith('.rtf')) {
    const raw = await file.text();
    const plain = stripRtfToPlainText(raw);
    const blocks: BlockItem[] = plain
      .split(/\n{2,}/)
      .filter((p) => p.trim().length > 0)
      .map((p) => ({ type: 'paragraph', text: p }));
    return renderBlocksToPdf(blocks, outName, file.name);
  }

  // .txt, .log, or other plain text formats
  const text = await file.text();
  const blocks: BlockItem[] = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => ({
      type: 'paragraph' as const,
      text: line || ' ',
      mono: lower.endsWith('.log'),
    }));
  return renderBlocksToPdf(blocks, outName, file.name);
}
