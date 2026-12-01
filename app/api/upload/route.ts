import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { PDFDocument } from 'pdf-lib';
import { getUploadsDir } from '@/lib/storage';

// A4 dimensions in points (72 DPI standard for PDF units)
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN = 36; // 0.5 inch margin

// Cleanup orphaned temporary files older than 30 minutes
function cleanupOldUploads(uploadsDir: string) {
  try {
    if (!fs.existsSync(uploadsDir)) return;
    const files = fs.readdirSync(uploadsDir);
    const now = Date.now();
    for (const f of files) {
      if (f.startsWith('sample-')) continue; // preserve sample files
      const fullPath = path.join(uploadsDir, f);
      const stat = fs.statSync(fullPath);
      // Older than 30 mins
      if (now - stat.mtimeMs > 30 * 60 * 1000) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch {
    // Non-fatal background cleanup
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: 'Uploaded file is empty (0 bytes)' }, { status: 400 });
    }

    const MAX_SIZE = 50 * 1024 * 1024; // 50MB limit
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'File exceeds 50MB limit' }, { status: 400 });
    }

    const lowerName = file.name.toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    const isJpg = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || file.type === 'image/jpeg';
    const isPng = lowerName.endsWith('.png') || file.type === 'image/png';

    if (!isPdf && !isJpg && !isPng) {
      return NextResponse.json(
        { error: 'Unsupported file format. Please upload a PDF document or JPG/PNG image.' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    let buffer = Buffer.from(bytes);

    let pageCount = 1;
    let finalFileName = file.name;

    if (isPdf) {
      try {
        const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        pageCount = pdfDoc.getPageCount();
      } catch (err) {
        console.warn('Could not parse PDF page count with pdf-lib, defaulting to 1:', err);
      }
    } else if (isJpg || isPng) {
      // Convert image to a standardized, printable A4 PDF document
      try {
        const pdfDoc = await PDFDocument.create();
        let embeddedImage;
        if (isJpg) {
          embeddedImage = await pdfDoc.embedJpg(buffer);
        } else {
          embeddedImage = await pdfDoc.embedPng(buffer);
        }

        const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
        const maxContentWidth = A4_WIDTH - MARGIN * 2;
        const maxContentHeight = A4_HEIGHT - MARGIN * 2;

        const { width, height } = embeddedImage.scaleToFit(maxContentWidth, maxContentHeight);

        page.drawImage(embeddedImage, {
          x: (A4_WIDTH - width) / 2,
          y: (A4_HEIGHT - height) / 2,
          width,
          height,
        });

        const pdfBytes = await pdfDoc.save();
        buffer = Buffer.from(pdfBytes);
        pageCount = 1;
        finalFileName = `${file.name.replace(/\.[^.]+$/, '')}_converted.pdf`;
      } catch (imgErr) {
        console.warn('Could not convert image to PDF, saving as raw image:', imgErr);
      }
    }

    // Save to uploads directory (uses /tmp/autoprints/uploads automatically on Vercel)
    const uploadsDir = getUploadsDir();
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Trigger background cleanup of files older than 30 mins
    cleanupOldUploads(uploadsDir);

    const safeBase = finalFileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    const safeName = `${Date.now()}_${safeBase}`;
    const filePath = path.join(uploadsDir, safeName);
    fs.writeFileSync(filePath, buffer);

    const fileUrl = `/uploads/${safeName}`;

    return NextResponse.json({
      success: true,
      fileUrl,
      fileName: file.name,
      storedFileName: safeName,
      fileSize: buffer.length,
      pageCount,
      isPdf: true,
      isImageConverted: isJpg || isPng,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to upload document';
    console.error('Upload error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
