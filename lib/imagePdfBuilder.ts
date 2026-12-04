import { PDFDocument } from 'pdf-lib';

export type ImageLayoutMode =
  | 'single_full'
  | 'id_card_dual'
  | 'collage_2up'
  | 'collage_4up'
  | 'passport_grid';

export type ImageFitMode = 'contain' | 'cover';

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
export function readImageFileForStudio(file: File): Promise<ScannedImageItem> {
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

/**
 * Renders a ScannedImageItem onto a temporary canvas with rotation & optional cover-crop,
 * returning raw JPEG Uint8Array bytes ready for pdf-lib embedding.
 */
function renderImageToJpegBytes(
  item: ScannedImageItem,
  targetBoxAspect?: number,
  fitMode: ImageFitMode = 'contain'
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
  if (layoutMode === 'id_card_dual' || layoutMode === 'collage_2up') return Math.ceil(imageCount / 2);
  if (layoutMode === 'collage_4up') return Math.ceil(imageCount / 4);
  if (layoutMode === 'passport_grid') return Math.max(1, imageCount); // 1 sheet of 6 passport photos per source image
  return imageCount;
}

/**
 * Builds a print-ready A4 PDF Blob from scanned/uploaded images according to the
 * customer's chosen document layout, fit mode, and scale percentage.
 */
export async function composeImagesToPdfBlob(
  images: ScannedImageItem[],
  layoutMode: ImageLayoutMode,
  fitMode: ImageFitMode,
  scalePercent: number
): Promise<{ blob: Blob; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();
  const clampedScale = Math.max(0.3, Math.min(1.0, scalePercent / 100));
  const contentW = A4_W - PAGE_MARGIN * 2;
  const contentH = A4_H - PAGE_MARGIN * 2;

  if (layoutMode === 'single_full') {
    for (const item of images) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const slotAspect = fitMode === 'cover' ? contentW / contentH : undefined;
      const { bytes } = await renderImageToJpegBytes(item, slotAspect, fitMode);
      const embedded = await pdfDoc.embedJpg(bytes);
      drawInSlot(page, embedded, PAGE_MARGIN, PAGE_MARGIN, contentW, contentH, clampedScale);
    }
  } else if (layoutMode === 'id_card_dual') {
    // Standard Indian ID Card (Aadhaar / PAN / Voter ID): ~85.6mm x 54mm (~243pt x 153pt)
    // Placed neatly stacked in top-half center of A4 (2 images per sheet), adjustable with scalePercent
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
        const { bytes } = await renderImageToJpegBytes(pair[idx], slotAspect, fitMode);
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
        const { bytes } = await renderImageToJpegBytes(pair[idx], slotAspect, fitMode);
        const embedded = await pdfDoc.embedJpg(bytes);
        drawInSlot(page, embedded, PAGE_MARGIN, slotY, slotW, slotH, clampedScale);
      }
    }
  } else if (layoutMode === 'collage_4up') {
    const gap = 16;
    const slotW = (contentW - gap) / 2;
    const slotH = (contentH - gap) / 2;
    for (let i = 0; i < images.length; i += 4) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const quad = images.slice(i, i + 4);
      for (let idx = 0; idx < quad.length; idx++) {
        const col = idx % 2;
        const row = Math.floor(idx / 2); // 0 = top, 1 = bottom
        const slotX = PAGE_MARGIN + col * (slotW + gap);
        const slotY = row === 0 ? PAGE_MARGIN + slotH + gap : PAGE_MARGIN;
        const slotAspect = fitMode === 'cover' ? slotW / slotH : undefined;
        const { bytes } = await renderImageToJpegBytes(quad[idx], slotAspect, fitMode);
        const embedded = await pdfDoc.embedJpg(bytes);
        drawInSlot(page, embedded, slotX, slotY, slotW, slotH, clampedScale);
      }
    }
  } else if (layoutMode === 'passport_grid') {
    // 8 passport photos (2 rows x 4 cols, 35mm x 45mm ~ 99pt x 128pt) per source photo
    const photoW = 108;
    const photoH = 136;
    const gapX = 24;
    const gapY = 24;
    const cols = 4;
    const rows = 2;
    const gridW = cols * photoW + (cols - 1) * gapX;
    const startX = (A4_W - gridW) / 2;
    const topStartY = A4_H - PAGE_MARGIN - 40 - photoH;

    for (const item of images) {
      const page = pdfDoc.addPage([A4_W, A4_H]);
      const { bytes } = await renderImageToJpegBytes(item, photoW / photoH, 'cover');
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
