import { PDFDocument } from 'pdf-lib';
import { normalizeImageFileIfHeic } from './documentPdfBuilder';

export type ImageLayoutMode =
  | 'single_full'
  | 'id_card_dual'
  | 'collage_2up'
  | 'collage_2up_landscape'
  | 'collage_4up'
  | 'collage_6up'
  | 'collage_9up'
  | 'passport_grid'
  | 'stamp_grid';

export type ImageFitMode = 'contain' | 'cover';
export type ImageFilterMode = 'original' | 'scan_bw' | 'high_contrast';

export interface ScannedImageItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  rotationDeg: 0 | 90 | 180 | 270;
}

const A4_W = 595.28;
const A4_H = 841.89;
const PAGE_MARGIN = 28;

/**
 * Loads a File into a normalized dataUrl + natural dimensions (handling browser EXIF orientation).
 */
export async function readImageFileForStudio(rawFile: File): Promise<ScannedImageItem> {
  const file = await normalizeImageFileIfHeic(rawFile);
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 2000;
        let w = img.naturalWidth || 1200;
        let h = img.naturalHeight || 1600;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas not supported');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        URL.revokeObjectURL(objectUrl);
        resolve({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name || 'scan.jpg',
          dataUrl,
          width: w,
          height: h,
          rotationDeg: 0,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not decode image: ${file.name}`));
    };
    img.src = objectUrl;
  });
}

function applyCanvasScanFilter(canvas: HTMLCanvasElement, filterMode: ImageFilterMode) {
  if (filterMode === 'original') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;

  if (filterMode === 'scan_bw') {
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      // Push light paper backgrounds to pure white, darken ink/text cleanly
      const stretched = Math.min(255, Math.max(0, (lum - 55) * (255 / 145)));
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    }
  } else if (filterMode === 'high_contrast') {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.min(255, Math.max(0, (data[i] - 25) * 1.24));
      data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - 25) * 1.24));
      data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - 25) * 1.24));
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Renders a ScannedImageItem onto a temporary canvas with rotation, optional cover-crop,
 * and optional document scan filter, returning raw JPEG Uint8Array bytes ready for pdf-lib embedding.
 */
function renderImageToJpegBytes(
  item: ScannedImageItem,
  targetBoxAspect?: number,
  fitMode: ImageFitMode = 'contain',
  filterMode: ImageFilterMode = 'original'
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const rotatedSwap = item.rotationDeg === 90 || item.rotationDeg === 270;
        const rawW = img.naturalWidth;
        const rawH = img.naturalHeight;
        const orientedW = rotatedSwap ? rawH : rawW;
        const orientedH = rotatedSwap ? rawW : rawH;

        // First render rotated full image
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = orientedW;
        rotCanvas.height = orientedH;
        const rctx = rotCanvas.getContext('2d');
        if (!rctx) throw new Error('Canvas unavailable');
        rctx.fillStyle = '#ffffff';
        rctx.fillRect(0, 0, orientedW, orientedH);
        rctx.translate(orientedW / 2, orientedH / 2);
        rctx.rotate((item.rotationDeg * Math.PI) / 180);
        rctx.drawImage(img, -rawW / 2, -rawH / 2);

        let finalCanvas = rotCanvas;

        // Apply center crop if cover mode is selected and slot aspect is provided
        if (fitMode === 'cover' && targetBoxAspect && targetBoxAspect > 0) {
          const srcAspect = orientedW / orientedH;
          let sx = 0;
          let sy = 0;
          let sw = orientedW;
          let sh = orientedH;
          if (srcAspect > targetBoxAspect) {
            sw = Math.round(orientedH * targetBoxAspect);
            sx = Math.round((orientedW - sw) / 2);
          } else {
            sh = Math.round(orientedW / targetBoxAspect);
            sy = Math.round((orientedH - sh) / 2);
          }
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = sw;
          cropCanvas.height = sh;
          const cctx = cropCanvas.getContext('2d');
          if (!cctx) throw new Error('Crop canvas unavailable');
          cctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
          finalCanvas = cropCanvas;
        }

        applyCanvasScanFilter(finalCanvas, filterMode);

        const dataUrl = finalCanvas.toDataURL('image/jpeg', 0.9);
        const base64 = dataUrl.split(',')[1];
        const binStr = atob(base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        resolve({ bytes, width: finalCanvas.width, height: finalCanvas.height });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to process image'));
    img.src = item.dataUrl;
  });
}

function drawInSlot(
  page: ReturnType<PDFDocument['addPage']>,
  embedded: Awaited<ReturnType<PDFDocument['embedJpg']>>,
  slotX: number,
  slotY: number,
  slotW: number,
  slotH: number,
  scaleFactor: number
) {
  const scaledMaxW = slotW * scaleFactor;
  const scaledMaxH = slotH * scaleFactor;
  const { width, height } = embedded.scaleToFit(scaledMaxW, scaledMaxH);
  page.drawImage(embedded, {
    x: slotX + (slotW - width) / 2,
    y: slotY + (slotH - height) / 2,
    width,
    height,
  });
}

export function estimatePdfPageCount(imageCount: number, layoutMode: ImageLayoutMode): number {
  if (imageCount <= 0) return 0;
  if (
    layoutMode === 'id_card_dual' ||
    layoutMode === 'collage_2up' ||
    layoutMode === 'collage_2up_landscape'
  ) {
    return Math.ceil(imageCount / 2);
  }
  if (layoutMode === 'collage_4up') return Math.ceil(imageCount / 4);
  if (layoutMode === 'collage_6up') return Math.ceil(imageCount / 6);
  if (layoutMode === 'collage_9up') return Math.ceil(imageCount / 9);
  if (layoutMode === 'passport_grid' || layoutMode === 'stamp_grid') return Math.max(1, imageCount);
  return imageCount;
}

/**
 * Builds a print-ready A4 PDF Blob from scanned/uploaded images according to the
 * customer's chosen document layout, fit mode, filter, and scale percentage.
 */
export async function composeImagesToPdfBlob(
  images: ScannedImageItem[],
  layoutMode: ImageLayoutMode,
  fitMode: ImageFitMode,
  scalePercent: number,
  filterMode: ImageFilterMode = 'original'
): Promise<{ blob: Blob; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();
  const clampedScale = Math.max(0.3, Math.min(1.0, scalePercent / 100));
  const contentW = A4_W - PAGE_MARGIN * 2;
  const contentH = A4_H - PAGE_MARGIN * 2;

  if (layoutMode === 'single_full') {
    for (const item of images) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const slotAspect = fitMode === 'cover' ? contentW / contentH : undefined;
      const { bytes } = await renderImageToJpegBytes(item, slotAspect, fitMode, filterMode);
      const embedded = await pdfDoc.embedJpg(bytes);
      drawInSlot(page, embedded, PAGE_MARGIN, PAGE_MARGIN, contentW, contentH, clampedScale);
    }
  } else if (layoutMode === 'id_card_dual') {
    const cardW = 300;
    const cardH = 190;
    const gap = 28;
    const slotX = (A4_W - cardW) / 2;

    for (let i = 0; i < images.length; i += 2) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const pair = images.slice(i, i + 2);
      const topY = A4_H - PAGE_MARGIN - 50 - cardH;
      const bottomY = topY - gap - cardH;

      const positions = [topY, bottomY];
      for (let idx = 0; idx < pair.length; idx++) {
        const slotAspect = fitMode === 'cover' ? cardW / cardH : undefined;
        const { bytes } = await renderImageToJpegBytes(pair[idx], slotAspect, fitMode, filterMode);
        const embedded = await pdfDoc.embedJpg(bytes);
        drawInSlot(page, embedded, slotX, positions[idx], cardW, cardH, clampedScale);
      }
    }
  } else if (layoutMode === 'collage_2up') {
    const gap = 18;
    const slotW = contentW;
    const slotH = (contentH - gap) / 2;
    for (let i = 0; i < images.length; i += 2) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const pair = images.slice(i, i + 2);
      for (let idx = 0; idx < pair.length; idx++) {
        const slotY = idx === 0 ? PAGE_MARGIN + slotH + gap : PAGE_MARGIN;
        const slotAspect = fitMode === 'cover' ? slotW / slotH : undefined;
        const { bytes } = await renderImageToJpegBytes(pair[idx], slotAspect, fitMode, filterMode);
        const embedded = await pdfDoc.embedJpg(bytes);
        drawInSlot(page, embedded, PAGE_MARGIN, slotY, slotW, slotH, clampedScale);
      }
    }
  } else if (layoutMode === 'collage_2up_landscape') {
    const landW = A4_H;
    const landH = A4_W;
    const gap = 18;
    const slotW = (landW - PAGE_MARGIN * 2 - gap) / 2;
    const slotH = landH - PAGE_MARGIN * 2;
    for (let i = 0; i < images.length; i += 2) {
      const page = pdfDoc.addPage([landW, landH]);
      const pair = images.slice(i, i + 2);
      for (let idx = 0; idx < pair.length; idx++) {
        const slotX = PAGE_MARGIN + idx * (slotW + gap);
        const slotAspect = fitMode === 'cover' ? slotW / slotH : undefined;
        const { bytes } = await renderImageToJpegBytes(pair[idx], slotAspect, fitMode, filterMode);
        const embedded = await pdfDoc.embedJpg(bytes);
        drawInSlot(page, embedded, slotX, PAGE_MARGIN, slotW, slotH, clampedScale);
      }
    }
  } else if (layoutMode === 'collage_4up' || layoutMode === 'collage_6up' || layoutMode === 'collage_9up') {
    const cols = layoutMode === 'collage_9up' ? 3 : 2;
    const rows = layoutMode === 'collage_4up' ? 2 : 3;
    const perSheet = cols * rows;
    const gap = 14;
    const slotW = (contentW - gap * (cols - 1)) / cols;
    const slotH = (contentH - gap * (rows - 1)) / rows;

    for (let i = 0; i < images.length; i += perSheet) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const slice = images.slice(i, i + perSheet);
      for (let idx = 0; idx < slice.length; idx++) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const slotX = PAGE_MARGIN + col * (slotW + gap);
        const slotY = PAGE_MARGIN + (rows - 1 - row) * (slotH + gap);
        const slotAspect = fitMode === 'cover' ? slotW / slotH : undefined;
        const { bytes } = await renderImageToJpegBytes(slice[idx], slotAspect, fitMode, filterMode);
        const embedded = await pdfDoc.embedJpg(bytes);
        drawInSlot(page, embedded, slotX, slotY, slotW, slotH, clampedScale);
      }
    }
  } else if (layoutMode === 'passport_grid' || layoutMode === 'stamp_grid') {
    const isStamp = layoutMode === 'stamp_grid';
    const photoW = isStamp ? 96 : 108;
    const photoH = isStamp ? 120 : 136;
    const gapX = isStamp ? 20 : 24;
    const gapY = isStamp ? 22 : 24;
    const cols = 4;
    const rows = isStamp ? 4 : 2;
    const gridW = cols * photoW + (cols - 1) * gapX;
    const startX = (A4_W - gridW) / 2;
    const topStartY = A4_H - PAGE_MARGIN - (isStamp ? 30 : 40) - photoH;

    for (const item of images) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const { bytes } = await renderImageToJpegBytes(item, photoW / photoH, 'cover', filterMode);
      const embedded = await pdfDoc.embedJpg(bytes);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sx = startX + c * (photoW + gapX);
          const sy = topStartY - r * (photoH + gapY);
          drawInSlot(page, embedded, sx, sy, photoW, photoH, clampedScale);
        }
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  return {
    blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
    pageCount: pdfDoc.getPageCount(),
  };
}
