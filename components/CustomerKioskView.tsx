'use client';

import React, { useState, useEffect } from 'react';
import {
  UploadCloud,
  Camera,
  FileText,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Zap,
  Printer,
  RefreshCw,
  QrCode,
  Clock,
  Lock,
  MapPin,
  Copy,
  Sliders,
  Eye,
  ExternalLink,
  X,
  RotateCw,
  AlertTriangle,
  Banknote,
  ChevronDown,
  Languages,
} from 'lucide-react';
import Link from 'next/link';
import { KIOSK_COPY, KioskLang } from '@/lib/kioskTranslations';
import { DocumentPreviewModal } from '@/components/DocumentPreviewModal';
import { ImageScanStudio } from '@/components/ImageScanStudio';
import {
  composeImagesToPdfBlob,
  ImageFilterMode,
  ImageFitMode,
  ImageLayoutMode,
  readImageFileForStudio,
  ScannedImageItem,
} from '@/lib/imagePdfBuilder';
import {
  convertDocumentFileToPdfBlob,
  isConvertibleDocumentFile,
  isStudioImageFile,
  mergePdfFilesToBlob,
  SUPPORTED_DOCUMENT_EXTENSIONS,
} from '@/lib/documentPdfBuilder';
import { ConsumablesStatus, UpiGatewayProvider } from '@/lib/types';

interface ShopData {
  id: string;
  slug: string;
  name: string;
  location: string;
  pricing: {
    bwPerPage: number;
    colorPerPage: number;
    duplexExtra: number;
  };
  isOpen: boolean;
  noticeMessage?: string;
  bulkDiscountThreshold?: number;
  bulkDiscountPercent?: number;
  printerName: string;
  paymentProvider?: UpiGatewayProvider;
}

interface UploadedFileInfo {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
}

interface CurrentJob {
  id: string;
  ticketNumber: string;
  status: 'uploaded' | 'under_review' | 'paid' | 'printing' | 'completed' | 'failed' | 'expired' | 'refunded';
  totalPrice: number;
  copies: number;
  colorMode: 'bw' | 'color';
  sides: 'single' | 'double';
  pageCount: number;
  progressPercent?: number;
  paymentMethod?: string;
  gatewayProvider?: string;
  utr?: string;
  errorMessage?: string;
  refundReason?: string;
  fileName: string;
  purgedAt?: string;
}

export function CustomerKioskView({
  initialShop,
  initialConsumables,
  qrToken,
}: {
  initialShop: ShopData;
  initialConsumables: ConsumablesStatus | null;
  qrToken: string;
}) {
  const shopSlug = initialShop.slug;

  const [shop] = useState<ShopData | null>(initialShop);
  const [loadingShop] = useState(false);

  // Stepper: 1: Upload, 2: Config & Pay, 3: Tracking
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Upload State
  const [isUploading, setIsUploading] = useState(false);
  const [fileInfo, setFileInfo] = useState<UploadedFileInfo | null>(null);

  // Document Viewer & Layout Controls (Stitch Campus Press)
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [pagesPerSheet, setPagesPerSheet] = useState<1 | 2 | 4>(1);
  const [currentPreviewPage, setCurrentPreviewPage] = useState<number>(1);

  // Print Config State
  const [colorMode, setColorMode] = useState<'bw' | 'color'>('bw');
  const [sides, setSides] = useState<'single' | 'double'>('double');
  const [copies, setCopies] = useState<number>(1);
  const [pageRange, setPageRange] = useState<'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState<string>('');
  const [paperSize, setPaperSize] = useState<'A4' | 'A3' | 'Legal'>('A4');
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  // Job & Payment State
  const [activeJob, setActiveJob] = useState<CurrentJob | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [consumablesStatus, setConsumablesStatus] = useState<ConsumablesStatus | null>(initialConsumables);

  // Real Dynamic UPI Gateway Modal State
  const [upiModal, setUpiModal] = useState<{
    orderNo: string;
    provider: string;
    upiLink: string;
    upiQrDataUrl: string;
    paymentUrl?: string;
    expiresAt?: string;
    amount: number;
    ticketNumber: string;
    payeeName: string;
    upiId: string;
    jobId: string;
  } | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [utrError, setUtrError] = useState('');

  // Fullscreen Preview Modal & Multi-Page Image Scan Studio State
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [scannedImages, setScannedImages] = useState<ScannedImageItem[]>([]);
  const [imageLayoutMode, setImageLayoutMode] = useState<ImageLayoutMode>('single_full');
  const [imageFitMode, setImageFitMode] = useState<ImageFitMode>('contain');
  const [imageFilterMode, setImageFilterMode] = useState<ImageFilterMode>('original');
  const [imageScalePercent, setImageScalePercent] = useState<number>(95);
  const [lang, setLang] = useState<KioskLang>('en');

  const toggleLanguage = (nextLang: KioskLang) => {
    setLang(nextLang);
    try {
      localStorage.setItem('autoprints_kiosk_lang', nextLang);
    } catch {
      // Ignore storage failures in private browsing
    }
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem('autoprints_kiosk_lang');
        if (saved === 'en' || saved === 'hi') {
          setLang(saved);
        }
      } catch {}
    });
    return () => {
      active = false;
    };
  }, []);

  const t = KIOSK_COPY[lang];

  // Web Audio chime helper for print completion
  const playCompletionChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14); // A5
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Audio autoplay policy fallback
    }
  };

  // Initial consumables color mode check
  useEffect(() => {
    if (initialConsumables && !initialConsumables.hasColorInk) {
      setColorMode('bw');
    }
  }, [initialConsumables]);

  // Connect to SSE stream for live supplies & toner updates
  useEffect(() => {
    const eventSource = new EventSource('/api/events');

    eventSource.addEventListener('supplies_update', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.slug === shopSlug && data.consumablesStatus) {
          setConsumablesStatus(data.consumablesStatus);
          if (!data.consumablesStatus.hasColorInk) {
            setColorMode('bw');
          }
        }
      } catch (err) {
        console.error('SSE supplies_update parse error:', err);
      }
    });

    return () => {
      eventSource.close();
    };
  }, [shopSlug]);

  // Connect to SSE stream for live updates when job is active
  useEffect(() => {
    if (!activeJob?.id) return;

    const eventSource = new EventSource('/api/events');

    eventSource.addEventListener('job_update', (e) => {
      try {
        const updated = JSON.parse(e.data);
        if (updated.id === activeJob.id) {
          setActiveJob((prev) => (prev ? { ...prev, ...updated } : updated));
          if (updated.status === 'paid' || updated.status === 'printing' || updated.status === 'completed' || updated.status === 'refunded') {
            setUpiModal(null);
            setStep(3);
          }
        }
      } catch (err) {
        console.error('SSE parse error:', err);
      }
    });

    return () => {
      eventSource.close();
    };
  }, [activeJob?.id]);

  // Poll UPI Gateway status every 3s while checkout modal is open
  useEffect(() => {
    if (!upiModal?.jobId) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/status?jobId=${encodeURIComponent(upiModal.jobId)}`);
        const data = await res.json();
        if (data.job) {
          setActiveJob((prev) => (prev ? { ...prev, ...data.job } : data.job));
          if (data.jobStatus === 'paid' || data.jobStatus === 'printing' || data.jobStatus === 'completed' || data.jobStatus === 'refunded') {
            setUpiModal(null);
            setStep(3);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (data.jobStatus === 'expired') {
            setUtrError('Payment order expired. Please close and create a new payment.');
          }
        }
      } catch {
        // Ignore transient network poll error
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [upiModal?.jobId]);

  // Poll active job status on Step 3 so refunds, failures, and completions sync across serverless lambdas
  useEffect(() => {
    if (step !== 3 || !activeJob?.id) return;
    if (activeJob.status === 'completed' || activeJob.status === 'refunded') return;
    const jobId = activeJob.id;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
        const data = await res.json();
        if (data.success && data.job) {
          setActiveJob((prev) => (prev ? { ...prev, ...data.job } : data.job));
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [step, activeJob?.id, activeJob?.status]);

  // Trigger completion sound when print job finishes
  useEffect(() => {
    if (activeJob?.status === 'completed') {
      playCompletionChime();
    }
  }, [activeJob?.status]);

  // Parse custom range to get effective printable page count
  const getSelectedPageCount = () => {
    if (!fileInfo) return 1;
    if (pageRange === 'all' || !customRange.trim()) return fileInfo.pageCount;

    const selected = new Set<number>();
    const parts = customRange.split(',').map((p) => p.trim());
    for (const part of parts) {
      if (part.includes('-')) {
        const [s, e] = part.split('-').map((v) => parseInt(v.trim(), 10));
        if (!isNaN(s) && !isNaN(e)) {
          const low = Math.max(1, Math.min(s, e));
          const high = Math.min(fileInfo.pageCount, Math.max(s, e));
          for (let p = low; p <= high; p++) selected.add(p);
        }
      } else {
        const p = parseInt(part, 10);
        if (!isNaN(p) && p >= 1 && p <= fileInfo.pageCount) selected.add(p);
      }
    }
    return selected.size > 0 ? selected.size : fileInfo.pageCount;
  };

  // Calculate pricing & physical paper sheets (mirrors server db.calculatePrice)
  const calculatePricingDetails = () => {
    if (!shop || !fileInfo) {
      return {
        total: 0,
        grossTotal: 0,
        discountAmount: 0,
        isBulkDiscountApplied: false,
        bulkDiscountThreshold: shop?.bulkDiscountThreshold || 0,
        bulkDiscountPercent: shop?.bulkDiscountPercent || 0,
        activePages: 0,
        totalPrintedPages: 0,
        rate: 0,
        duplexExtra: 0,
        sheetCount: 0,
      };
    }
    const activePages = getSelectedPageCount();
    const rate = colorMode === 'color' ? shop.pricing.colorPerPage : shop.pricing.bwPerPage;
    const duplexExtra = sides === 'double' ? (shop.pricing.duplexExtra || 0) : 0;
    const sizeMultiplier = paperSize === 'A3' ? 2.0 : paperSize === 'Legal' ? 1.25 : 1.0;
    const baseUnitRate = (rate + duplexExtra) * sizeMultiplier;
    const totalPrintedPages = activePages * copies;
    const grossTotal = Math.round(totalPrintedPages * baseUnitRate);

    const bulkDiscountThreshold = Number(shop.bulkDiscountThreshold || 0);
    const bulkDiscountPercent = Number(shop.bulkDiscountPercent || 0);
    let discountAmount = 0;
    let isBulkDiscountApplied = false;
    if (bulkDiscountThreshold > 0 && bulkDiscountPercent > 0 && totalPrintedPages >= bulkDiscountThreshold) {
      discountAmount = Math.round((grossTotal * bulkDiscountPercent) / 100);
      isBulkDiscountApplied = discountAmount > 0;
    }

    const total = activePages > 0 ? Math.max(1, grossTotal - discountAmount) : 0;

    // Physical sheets calculation with N-Up and Duplex
    const physicalSides = Math.ceil(activePages / pagesPerSheet);
    const sheetCount = sides === 'double' ? Math.ceil(physicalSides / 2) * copies : physicalSides * copies;

    return {
      total,
      grossTotal,
      discountAmount,
      isBulkDiscountApplied,
      bulkDiscountThreshold,
      bulkDiscountPercent,
      activePages,
      totalPrintedPages,
      rate,
      duplexExtra,
      sheetCount,
    };
  };

  const pricingDetails = calculatePricingDetails();
  const estimatedPrice = pricingDetails.total;

  const uploadPdfBlob = async (pdfBlob: Blob, uploadName: string, knownPageCount: number) => {
    const presignRes = await fetch('/api/upload/presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: uploadName,
        fileType: 'application/pdf',
        fileSize: pdfBlob.size,
      }),
    });
    const presign = await presignRes.json();

    if (presign.success && presign.mode === 'supabase_direct' && presign.uploadUrl) {
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: pdfBlob,
      });
      if (!putRes.ok) {
        throw new Error(`Direct cloud upload failed (${putRes.status})`);
      }

      setFileInfo({
        fileUrl: presign.fileUrl,
        fileName: uploadName,
        fileSize: pdfBlob.size,
        pageCount: knownPageCount,
      });
      setCurrentPreviewPage(1);
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const formData = new FormData();
    formData.append('file', new File([pdfBlob], uploadName, { type: 'application/pdf' }));
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();

    if (data.success) {
      setFileInfo({
        fileUrl: data.fileUrl,
        fileName: data.fileName,
        fileSize: data.fileSize,
        pageCount: data.pageCount || knownPageCount || 1,
      });
      setCurrentPreviewPage(1);
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      alert(data.error || 'Upload failed');
    }
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const pdfFiles = files.filter(
      (f) => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf'
    );
    const docFiles = files.filter((f) => isConvertibleDocumentFile(f));
    const legacyDocFile = files.find((f) => f.name.toLowerCase().endsWith('.doc'));
    const imageFiles = files.filter((f) => isStudioImageFile(f));

    // 1. Handle 1 or more PDFs (merges multiple PDFs into a single print job automatically)
    if (pdfFiles.length > 0 && pdfFiles.length === files.length) {
      if (pdfFiles.some((f) => f.size > 50 * 1024 * 1024)) {
        alert('File exceeds 50MB limit.');
        return;
      }
      setIsUploading(true);
      try {
        setScannedImages([]);
        const merged = await mergePdfFilesToBlob(pdfFiles);
        if (merged.blob.size > 50 * 1024 * 1024) {
          alert('Combined PDF exceeds 50MB limit.');
          return;
        }
        await uploadPdfBlob(merged.blob, merged.fileName, merged.pageCount);
      } catch (err: unknown) {
        alert('Upload failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
      } finally {
        setIsUploading(false);
      }
      return;
    }

    // 2. Handle Office / Spreadsheets / Text / Markdown / HTML / JSON / RTF documents
    if (docFiles.length > 0) {
      const targetDoc = docFiles[0];
      if (targetDoc.size > 50 * 1024 * 1024) {
        alert('File exceeds 50MB limit.');
        return;
      }
      setIsUploading(true);
      try {
        setScannedImages([]);
        const converted = await convertDocumentFileToPdfBlob(targetDoc);
        if (converted.blob.size > 50 * 1024 * 1024) {
          alert('Converted PDF exceeds 50MB limit.');
          return;
        }
        await uploadPdfBlob(converted.blob, converted.fileName, converted.pageCount);
      } catch (err: unknown) {
        alert('Could not convert document: ' + (err instanceof Error ? err.message : 'Unknown error'));
      } finally {
        setIsUploading(false);
      }
      return;
    }

    // 3. Legacy binary .doc notice
    if (legacyDocFile && imageFiles.length === 0) {
      alert('Legacy .doc format is not supported in browser. Please save as .docx or .pdf and upload again.');
      return;
    }

    // 4. Handle 1 or more images / HEIC / camera scans -> open or append to Scan & Collage Studio
    if (imageFiles.length === 0) {
      alert('Unsupported file format. Supported: PDF, DOCX, XLSX, CSV, TXT, MD, HTML, JSON, RTF, JPG, PNG, WEBP, HEIC.');
      return;
    }

    setIsUploading(true);
    try {
      const loaded = await Promise.all(imageFiles.map((imgFile) => readImageFileForStudio(imgFile)));
      setScannedImages((prev) => [...prev, ...loaded]);
      setFileInfo(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Could not read selected image');
    } finally {
      setIsUploading(false);
    }
  };

  const handleBuildAndUploadFromImages = async () => {
    if (scannedImages.length === 0) return;
    setIsUploading(true);
    try {
      const { blob, pageCount } = await composeImagesToPdfBlob(
        scannedImages,
        imageLayoutMode,
        imageFitMode,
        imageScalePercent,
        imageFilterMode
      );
      if (blob.size > 50 * 1024 * 1024) {
        alert('Combined PDF exceeds 50MB limit. Please remove a few high-res photos.');
        return;
      }
      const label =
        imageLayoutMode === 'id_card_dual'
          ? 'ID_Card_Print'
          : imageLayoutMode === 'passport_grid'
          ? 'Passport_Photos'
          : imageLayoutMode === 'collage_2up' || imageLayoutMode === 'collage_4up'
          ? 'Photo_Collage'
          : 'Scanned_Pages';
      await uploadPdfBlob(blob, `${label}_${scannedImages.length}imgs.pdf`, pageCount);
    } catch (err: unknown) {
      alert('Could not prepare PDF: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setIsUploading(false);
    }
  };

  // Shared helper to create or reuse an un-paid job for the current uploaded file
  const createOrReusePendingJob = async () => {
    if (!fileInfo || !shop) return null;
    const jobRes = await fetch('/api/jobs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-qr-token': qrToken,
      },
      body: JSON.stringify({
        shopSlug,
        fileName: fileInfo.fileName,
        fileUrl: fileInfo.fileUrl,
        fileSize: fileInfo.fileSize,
        pageCount: fileInfo.pageCount,
        copies,
        colorMode,
        sides,
        pageRange: pageRange === 'custom' && customRange.trim() ? customRange.trim() : 'all',
        paperSize,
      }),
    });

    const jobData = await jobRes.json();
    if (!jobData.success) {
      throw new Error(jobData.error || 'Failed to create job');
    }

    const createdJob = jobData.job;
    setActiveJob(createdJob);
    return createdJob;
  };

  // Create Job & Trigger Real UPI Intent / Dynamic QR
  const handlePayUPI = async (paymentApp: string = 'PhonePe') => {
    if (!fileInfo || !shop) return;
    setIsProcessingPayment(true);

    try {
      const createdJob = await createOrReusePendingJob();
      if (!createdJob) return;

      // 2. Generate Real Order & Dynamic UPI DeepLink
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: createdJob.id }),
      });
      const orderData = await orderRes.json();

      if (orderData.success) {
        setUtrInput('');
        setUtrError('');
        setUpiModal({
          orderNo: orderData.orderNo,
          provider: orderData.provider || 'direct_upi',
          upiLink: orderData.upiLink,
          upiQrDataUrl: orderData.upiQrDataUrl,
          paymentUrl: orderData.paymentUrl,
          expiresAt: orderData.expiresAt,
          amount: orderData.amount,
          ticketNumber: orderData.ticketNumber,
          payeeName: orderData.payeeName,
          upiId: orderData.upiId,
          jobId: createdJob.id,
        });

        // Launch hosted checkout (Paytm PG / PhonePe PG) in new tab or native UPI app on mobile
        if (paymentApp !== 'UPI QR' && typeof window !== 'undefined') {
          try {
            if (orderData.paymentUrl) {
              window.open(orderData.paymentUrl, '_blank', 'noopener,noreferrer');
            } else {
              window.location.href = orderData.upiLink;
            }
          } catch (e) {
            console.warn('Could not launch native UPI intent:', e);
          }
        }
      } else {
        alert(orderData.error || 'Could not initialize UPI payment order.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      alert('Payment initialization failed: ' + message);
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Submit Cash-at-Counter Request (Always requires explicit counter operator approval)
  const handlePayCash = async () => {
    if (!fileInfo || !shop) return;
    setIsProcessingPayment(true);

    try {
      const createdJob = await createOrReusePendingJob();
      if (!createdJob) return;

      const res = await fetch('/api/payments/cash-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: createdJob.id }),
      });
      const data = await res.json();
      if (!data.success || !data.job) {
        throw new Error(data.error || 'Could not create cash print request.');
      }

      setUpiModal(null);
      setActiveJob(data.job);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      alert('Cash order failed: ' + message);
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Submit 12-digit UTR (mynkdev-21/upi-gateway direct UPI verification flow)
  const handleSubmitUtr = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!upiModal) return;
    setUtrError('');

    const cleanUtr = utrInput.trim();
    if (!/^\d{12}$/.test(cleanUtr)) {
      setUtrError('Please enter the exact 12-digit numeric UTR / UPI Reference Number from your payment app.');
      return;
    }

    setIsProcessingPayment(true);
    try {
      const res = await fetch('/api/payments/submit-utr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: upiModal.jobId,
          utr: cleanUtr,
        }),
      });
      const data = await res.json();
      if (data.success && data.job) {
        setActiveJob(data.job);
      } else {
        setUtrError(data.error || 'Failed to submit UTR.');
      }
    } catch (err: unknown) {
      setUtrError(err instanceof Error ? err.message : 'Failed to submit UTR.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Manual status check against UPI Gateway verifier
  const handleCheckGatewayStatusNow = async () => {
    if (!upiModal) return;
    setIsProcessingPayment(true);
    setUtrError('');
    try {
      const res = await fetch(`/api/payments/status?jobId=${encodeURIComponent(upiModal.jobId)}&force=true`);
      const data = await res.json();
      if (data.job) {
        setActiveJob(data.job);
        if (data.jobStatus === 'paid' || data.jobStatus === 'printing' || data.jobStatus === 'completed') {
          setUpiModal(null);
          setStep(3);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          setUtrError('Payment not reflected yet. If you just paid, wait 5 seconds or submit your 12-digit UTR below.');
        }
      }
    } catch {
      setUtrError('Could not reach verification server. Please try again.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  if (loadingShop) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-stone-500">
          <RefreshCw className="w-8 h-8 animate-spin text-orange-600" />
          <p className="text-sm font-medium">Connecting to Print Counter Kiosk...</p>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4 border border-orange-100">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-stone-900 mb-2">Print Shop Not Found</h1>
          <p className="text-xs text-stone-600 mb-6 leading-relaxed">
            No print counter is registered under <strong>{shopSlug}</strong>. If you are the shopkeeper, set up your shop profile in the Counter Manager Desktop App.
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition"
          >
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  const shopName = shop.name;
  const shopLocation = shop.location || 'Self-Service Counter';
  const shopInitial = (shopName.trim()[0] || 'A').toUpperCase();

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col items-center selection:bg-orange-500 selection:text-white">
      {/* Responsive Workstation Shell (Phone: Mobile Kiosk, Tablet/Laptop: Studio Console) */}
      <div className="w-full max-w-md sm:max-w-2xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl min-h-screen bg-[#F7F5F0] sm:border-x sm:border-stone-200/90 flex flex-col sm:shadow-xl relative transition-all duration-200">
        
        {/* 1. Header (Sticky) with Counter PC Dual Switcher */}
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200/80 px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center text-white font-bold text-base shadow-sm">
              {shopInitial}
            </div>
            <div>
              <h1 className="font-bold text-sm sm:text-base tracking-tight text-stone-900 flex items-center gap-1.5">
                {shopName}
              </h1>
              <div className="flex items-center gap-2 text-[11px] sm:text-xs text-stone-500 mt-0.5">
                {shop.isOpen ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                    {t.openNow}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
                    {t.counterPaused}
                  </span>
                )}
                <span className="flex items-center gap-1 text-stone-500 truncate max-w-[120px] sm:max-w-xs">
                  <MapPin className="w-3 h-3 text-orange-600 flex-shrink-0" />
                  <span>{shopLocation}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className="inline-flex items-center bg-[#FAF8F5] border border-stone-200 rounded-xl p-0.5 shadow-2xs"
              role="group"
              aria-label="Language"
            >
              <Languages className="w-3.5 h-3.5 text-orange-600 ml-2 mr-1 hidden sm:block" />
              <button
                type="button"
                onClick={() => toggleLanguage('en')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  lang === 'en' ? 'bg-orange-600 text-white shadow-xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => toggleLanguage('hi')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  lang === 'hi' ? 'bg-orange-600 text-white shadow-xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                हिंदी
              </button>
            </div>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-stone-600 bg-[#FAF8F5] px-2.5 py-1.5 rounded-lg border border-stone-200">
              <Printer className="w-3.5 h-3.5 text-orange-600" />
              <span className="font-medium">{shop.printerName || 'Printer Ready'}</span>
            </div>
          </div>
        </header>

        {/* Instant Rates Strip */}
        <div className="bg-white border-b border-stone-200/80 px-4 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5 sm:gap-4">
            <span className="text-stone-600">
              {t.bwLabel}: <strong className="text-stone-900 font-bold">₹{shop.pricing.bwPerPage}</strong>
              {t.perPage}
            </span>
            <span className="text-stone-300">•</span>
            <span className="text-stone-600">
              {t.colorLabel}: <strong className="text-orange-600 font-bold">₹{shop.pricing.colorPerPage}</strong>
              {t.perPage}
            </span>
          </div>
          <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60 font-medium flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t.autoDeleteBadge}</span>
          </span>
        </div>

        {/* Shopkeeper Notice / Paused Banner */}
        {!shop.isOpen && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3 flex items-center gap-2 text-xs text-amber-900 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>{t.pausedBanner}</span>
          </div>
        )}
        {shop.noticeMessage && (
          <div className="bg-orange-50/70 border-b border-orange-200/80 px-4 sm:px-6 py-2 text-xs text-orange-900 font-medium">
            <strong>{t.noticePrefix}</strong> {shop.noticeMessage}
          </div>
        )}

        {/* 2. Campus Stepper Indicator */}
        <div className="px-4 sm:px-8 py-3 sm:py-3.5 bg-white border-b border-stone-200/80 shadow-2xs">
          <div className="flex items-center justify-between relative px-2 max-w-xl mx-auto">
            <div className="absolute left-6 right-6 top-3.5 h-[2px] bg-stone-100 -z-0"></div>
            <div
              className="absolute left-6 top-3.5 h-[2px] bg-orange-600 transition-all duration-300 -z-0"
              style={{
                width: step === 1 ? '15%' : step === 2 ? '50%' : '100%',
              }}
            ></div>

            {/* Step 1 */}
            <button
              type="button"
              onClick={() => {
                if (step === 2) setStep(1);
              }}
              className={`flex flex-col items-center gap-1 z-10 ${step === 2 ? 'cursor-pointer hover:opacity-80' : ''}`}
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold transition ${
                  step >= 1
                    ? 'bg-orange-600 text-white ring-4 ring-orange-100 shadow-sm'
                    : 'bg-stone-100 text-stone-400 border border-stone-200'
                }`}
              >
                {step > 1 ? <CheckCircle2 className="w-4 h-4 text-white" /> : '1'}
              </div>
              <span className={`text-[10px] font-bold ${step === 1 ? 'text-orange-600' : 'text-stone-500'}`}>
                {t.step1Label}
              </span>
            </button>

            {/* Step 2 */}
            <button
              type="button"
              disabled={!fileInfo}
              onClick={() => {
                if (fileInfo && step === 1) setStep(2);
              }}
              className={`flex flex-col items-center gap-1 z-10 ${fileInfo && step === 1 ? 'cursor-pointer hover:opacity-80' : ''}`}
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold transition ${
                  step >= 2
                    ? 'bg-orange-600 text-white ring-4 ring-orange-100 shadow-sm'
                    : 'bg-stone-100 text-stone-400 border border-stone-200'
                }`}
              >
                {step > 2 ? <CheckCircle2 className="w-4 h-4 text-white" /> : '2'}
              </div>
              <span className={`text-[10px] font-bold ${step === 2 ? 'text-orange-600' : 'text-stone-500'}`}>
                {t.step2Label}
              </span>
            </button>

            {/* Step 3 */}
            <div className="flex flex-col items-center gap-1 z-10">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold transition ${
                  step === 3
                    ? 'bg-emerald-600 text-white ring-4 ring-emerald-100 shadow-sm'
                    : 'bg-stone-100 text-stone-400 border border-stone-200'
                }`}
              >
                3
              </div>
              <span className={`text-[10px] font-bold ${step === 3 ? 'text-emerald-700' : 'text-stone-500'}`}>
                {t.step3Label}
              </span>
            </div>
          </div>
        </div>

        {/* MAIN BODY PER STEP */}
        <main className={`p-4 sm:p-6 lg:p-8 flex-1 flex flex-col gap-4 sm:gap-6 bg-[#F7F5F0] ${step === 2 ? 'pb-36 lg:pb-12' : 'pb-24 lg:pb-12'}`}>

          {/* ======================================================== */}
          {/* STEP 1: UPLOAD (Crisp Off-White Minimalist)              */}
          {/* ======================================================== */}
          {step === 1 && (
            <>
              {/* Resume previously uploaded file banner if present */}
              {fileInfo && (
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-3.5 sm:p-4 flex items-center justify-between text-xs text-orange-950 shadow-xs">
                  <div className="flex items-center gap-2.5 truncate">
                    <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-orange-600 flex-shrink-0" />
                    <span className="font-semibold truncate sm:text-sm">
                      {t.resumeBannerLabel} {fileInfo.fileName}
                    </span>
                    <span className="text-emerald-700 text-[11px] sm:text-xs font-bold">
                      ({fileInfo.pageCount} {fileInfo.pageCount === 1 ? t.pageWord : t.pagesWord})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 flex-shrink-0 ml-2 text-xs sm:text-sm"
                  >
                    <span>{t.resumeContinue}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {scannedImages.length > 0 ? (
                <ImageScanStudio
                  images={scannedImages}
                  layoutMode={imageLayoutMode}
                  fitMode={imageFitMode}
                  filterMode={imageFilterMode}
                  scalePercent={imageScalePercent}
                  isBuilding={isUploading}
                  lang={lang}
                  onAddFiles={(files) => handleFilesSelected(files)}
                  onUpdateImages={setScannedImages}
                  onChangeLayout={setImageLayoutMode}
                  onChangeFit={setImageFitMode}
                  onChangeFilter={setImageFilterMode}
                  onChangeScale={setImageScalePercent}
                  onConfirmBuildPdf={handleBuildAndUploadFromImages}
                  onClearAll={() => {
                    setScannedImages([]);
                    setFileInfo(null);
                  }}
                />
              ) : (
              /* Upload Drop Zone Container */
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleFilesSelected(e.dataTransfer.files);
                  }
                }}
                className={`border-2 border-dashed rounded-2xl p-7 sm:p-12 lg:p-16 flex flex-col items-center justify-center text-center transition-all duration-200 relative bg-white shadow-xs ${
                  isDragging
                    ? 'border-orange-500 bg-orange-50/40 ring-2 ring-orange-500/30'
                    : isUploading
                    ? 'border-orange-500 bg-orange-50/20'
                    : 'border-stone-300 hover:border-orange-500 hover:bg-orange-50/10'
                }`}
              >
                <input
                  id="file-upload"
                  type="file"
                  multiple
                  className="hidden"
                  accept={`${SUPPORTED_DOCUMENT_EXTENSIONS},image/*`}
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />

                <input
                  id="camera-upload-input"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />

                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mb-3 sm:mb-4 shadow-xs border border-orange-100">
                  {isUploading ? (
                    <RefreshCw className="w-7 h-7 sm:w-8 sm:h-8 animate-spin" />
                  ) : (
                    <UploadCloud className="w-7 h-7 sm:w-8 sm:h-8" />
                  )}
                </div>

                <h3 className="font-bold text-lg sm:text-xl text-stone-900 mb-1 sm:mb-1.5">
                  {isUploading
                    ? t.uploadingTitle
                    : isDragging
                    ? t.dropTitle
                    : t.uploadTitle}
                </h3>
                <p className="text-xs sm:text-sm text-stone-500 max-w-sm mb-5">
                  {t.uploadSubtitle} ({t.upToLimit})
                </p>

                {/* Primary & Camera CTAs */}
                <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-sm sm:max-w-md">
                  <label
                    htmlFor="file-upload"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md shadow-orange-600/20 cursor-pointer active:scale-95 transition"
                  >
                    <UploadCloud className="w-5 h-5" />
                    <span>{t.chooseFileBtn}</span>
                  </label>

                  <label
                    htmlFor="camera-upload-input"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white hover:bg-[#FAF8F5] border-2 border-stone-300 text-sm font-bold text-stone-800 shadow-xs cursor-pointer active:scale-95 transition"
                  >
                    <Camera className="w-5 h-5 text-orange-600" />
                    <span>{t.scanCameraBtn}</span>
                  </label>
                </div>
              </div>
              )}

              {/* Responsive 2-Card Assurance Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Card 1: Privacy Guarantee */}
                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3.5 flex flex-col justify-between text-xs shadow-xs">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-emerald-950">
                      <Lock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>{t.privacyTitle}</span>
                    </div>
                    <p className="text-emerald-800/80 text-[11px] leading-relaxed mt-1">
                      {t.privacyDesc}
                    </p>
                  </div>
                  <span className="text-[10px] text-emerald-700 font-semibold mt-2">{t.privacyTag}</span>
                </div>

                {/* Card 2: No WhatsApp Needed */}
                <div className="bg-white border border-stone-200 rounded-xl p-3.5 flex flex-col justify-between text-xs shadow-xs">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-stone-900">
                      <Zap className="w-4 h-4 text-orange-600 flex-shrink-0" />
                      <span>{t.noWhatsappTitle}</span>
                    </div>
                    <p className="text-stone-500 text-[11px] leading-relaxed mt-1">
                      {t.noWhatsappDesc}
                    </p>
                  </div>
                  <span className="text-[10px] text-stone-600 font-semibold mt-2">{t.noWhatsappTag}</span>
                </div>
              </div>
            </>
          )}

          {/* ======================================================== */}
          {/* STEP 2: CONFIGURATION & PREVIEW (Off-White & Minimal)    */}
          {/* ======================================================== */}
          {step === 2 && fileInfo && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN (Laptop: Sticky Document & Sheet Console) */}
              <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
                {/* Interactive In-Context Document Viewer */}
                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
                {/* Document Bar: File info + Quick Controls */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100">
                  <div className="flex items-center gap-2.5 truncate">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-100 text-orange-600 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="truncate">
                      <span className="text-xs font-bold text-stone-900 block truncate max-w-[140px] sm:max-w-xs">
                        {fileInfo.fileName}
                      </span>
                      <span className="text-[11px] text-stone-500 font-medium">
                        <strong className="text-emerald-700 font-bold">{fileInfo.pageCount} pages</strong> • {(fileInfo.fileSize / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    </div>
                  </div>

                  {/* Document Action Buttons: Edit Layout & Change */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {scannedImages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 text-xs font-bold transition"
                        title="Add more pages, change collage layout, or resize images"
                      >
                        {t.editLayoutBtn}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setFileInfo(null);
                        setScannedImages([]);
                        setStep(1);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-stone-100 border border-stone-200 text-stone-600 hover:text-red-600 text-xs font-semibold transition"
                      title="Upload different file"
                    >
                      {t.changeFileBtn}
                    </button>
                  </div>
                </div>

                {/* Inline Canvas Sheet Simulator (Clean Off-White Stage) */}
                <div className="bg-stone-100/70 border border-stone-200 rounded-xl p-4 flex flex-col items-center justify-center relative overflow-hidden min-h-[260px]">
                  {/* Virtual Paper Sheet */}
                  <div
                    className={`bg-white rounded-md shadow-lg border border-stone-300 p-4 flex flex-col justify-between text-stone-800 transition-all duration-300 select-none relative ${
                      orientation === 'portrait' ? 'w-48 h-64 sm:w-52 sm:h-72' : 'w-64 h-48 sm:w-72 sm:h-52'
                    }`}
                    style={{
                      transform: `rotate(${rotation}deg)`,
                    }}
                  >
                    {/* Paper Header */}
                    <div className="flex items-center justify-between border-b border-stone-200 pb-1.5 text-[9px] text-stone-500 font-mono font-bold uppercase tracking-wider">
                      <span className="truncate max-w-[110px]">{fileInfo.fileName}</span>
                      <span className="text-orange-600 font-bold">Pg {currentPreviewPage}/{fileInfo.pageCount}</span>
                    </div>

                    {/* Simulated Document Content based on Layout (Pages-per-sheet) */}
                    <div className="flex-1 flex flex-col justify-center py-2">
                      {pagesPerSheet === 1 && (
                        <div className="flex flex-col gap-1.5">
                          <div className="h-3 bg-stone-900 rounded w-3/4"></div>
                          <div className="h-1.5 bg-stone-200 rounded w-full"></div>
                          <div className="h-1.5 bg-stone-200 rounded w-5/6"></div>
                          <div className="h-1.5 bg-stone-200 rounded w-4/6"></div>
                          <div className="my-1.5 p-1.5 bg-[#FAF8F5] rounded border border-stone-200 flex items-center justify-center text-center">
                            <span className="text-[10px] font-bold text-stone-700">
                              {colorMode === 'color' ? 'Full Color HD Print' : 'Laser Monochrome'}
                            </span>
                          </div>
                          <div className="h-1.5 bg-stone-200 rounded w-full"></div>
                          <div className="h-1.5 bg-stone-200 rounded w-2/3"></div>
                        </div>
                      )}

                      {pagesPerSheet === 2 && (
                        <div className="grid grid-cols-2 gap-2 h-full py-1">
                          <div className="bg-[#FAF8F5] border border-stone-200 rounded p-1.5 flex flex-col gap-1">
                            <div className="text-[8px] font-mono text-stone-500 font-bold">Page {currentPreviewPage}</div>
                            <div className="h-2 bg-stone-800 rounded w-3/4"></div>
                            <div className="h-1 bg-stone-200 rounded w-full"></div>
                            <div className="h-1 bg-stone-200 rounded w-5/6"></div>
                            <div className="h-1 bg-stone-200 rounded w-2/3"></div>
                          </div>
                          <div className="bg-[#FAF8F5] border border-stone-200 rounded p-1.5 flex flex-col gap-1">
                            <div className="text-[8px] font-mono text-stone-500 font-bold">
                              Page {Math.min(currentPreviewPage + 1, fileInfo.pageCount)}
                            </div>
                            <div className="h-2 bg-stone-800 rounded w-3/4"></div>
                            <div className="h-1 bg-stone-200 rounded w-full"></div>
                            <div className="h-1 bg-stone-200 rounded w-5/6"></div>
                            <div className="h-1 bg-stone-200 rounded w-2/3"></div>
                          </div>
                        </div>
                      )}

                      {pagesPerSheet === 4 && (
                        <div className="grid grid-cols-2 gap-1.5 h-full py-1">
                          {[0, 1, 2, 3].map((idx) => (
                            <div key={idx} className="bg-[#FAF8F5] border border-stone-200 rounded p-1 flex flex-col gap-0.5">
                              <div className="text-[7px] font-mono text-stone-500 font-bold">
                                P.{Math.min(currentPreviewPage + idx, fileInfo.pageCount)}
                              </div>
                              <div className="h-1.5 bg-stone-800 rounded w-2/3"></div>
                              <div className="h-1 bg-stone-200 rounded w-full"></div>
                              <div className="h-1 bg-stone-200 rounded w-1/2"></div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Paper Footer */}
                    <div className="flex items-center justify-between pt-1 border-t border-stone-200 text-[8px] text-stone-500 font-mono">
                      <span>{paperSize} • {sides === 'double' ? 'Duplex' : 'Single'}</span>
                      <span className="text-emerald-700 font-semibold">Print-Ready</span>
                    </div>
                  </div>

                  {/* Stepper & Zoom controls beneath paper */}
                  <div className="flex items-center justify-between w-full max-w-xs mt-4 pt-3 border-t border-stone-200">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={currentPreviewPage <= 1}
                        onClick={() => setCurrentPreviewPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:bg-[#FAF8F5] disabled:opacity-40 text-stone-800 text-xs font-bold transition active:scale-95 shadow-2xs"
                      >
                        ‹ Prev
                      </button>
                      <span className="text-xs text-stone-600 font-mono px-2 font-medium">
                        {currentPreviewPage} / {fileInfo.pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={currentPreviewPage >= fileInfo.pageCount}
                        onClick={() => setCurrentPreviewPage((p) => Math.min(fileInfo.pageCount, p + 1))}
                        className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:bg-[#FAF8F5] disabled:opacity-40 text-stone-800 text-xs font-bold transition active:scale-95 shadow-2xs"
                      >
                        Next ›
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen(true)}
                      className="text-[11px] text-orange-600 hover:text-orange-700 font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-[#FAF8F5] transition shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{t.zoomBtn}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Workstation Desktop Side Badge */}
              <div className="hidden lg:flex bg-white border border-stone-200 rounded-xl p-3.5 items-center justify-between text-xs shadow-2xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span className="font-semibold text-stone-800">{t.privacyFooterActive}</span>
                </div>
                <span className="text-[11px] text-stone-500 font-mono">
                  {t.autoWipeTag}
                </span>
              </div>
            </div>

            {/* RIGHT COLUMN: CONFIG FORM, BILL CARD & PAYMENT */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              {/* Refill / Toner Depleted Alert Banner */}
              {consumablesStatus?.isPausedForRefill && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center flex-shrink-0 text-amber-800">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs uppercase tracking-wider text-amber-950">
                        {t.tonerPauseTitle}
                      </h4>
                      <p className="text-xs text-amber-900 mt-0.5">
                        {t.tonerPauseDesc}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-amber-200/80 text-amber-900 font-bold px-2.5 py-1 rounded-md border border-amber-300 whitespace-nowrap self-start sm:self-center">
                    {t.resumesSoon}
                  </span>
                </div>
              )}

              {/* Print Config Form */}
              <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 shadow-sm">
                
                {/* 1. Color Mode */}
                <div>
                  <label className="text-xs font-bold text-stone-900 uppercase tracking-wider block mb-2">
                    {t.sec1Color}
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setColorMode('bw')}
                      className={`p-3 rounded-xl border text-left flex flex-col transition ${
                        colorMode === 'bw'
                          ? 'border-2 border-orange-600 bg-orange-50/40 text-stone-900 shadow-xs ring-1 ring-orange-500/20'
                          : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs sm:text-sm">{t.bwLabel}</span>
                        {colorMode === 'bw' && <CheckCircle2 className="w-4 h-4 text-orange-600" />}
                      </div>
                      <span className="text-base font-extrabold text-stone-900">
                        ₹{shop?.pricing.bwPerPage}{t.perPage}
                      </span>
                      <span className="text-[10px] text-stone-500 mt-0.5">{t.bwNormalDesc}</span>
                    </button>

                    <button
                      type="button"
                      disabled={consumablesStatus?.hasColorInk === false}
                      onClick={() => {
                        if (consumablesStatus?.hasColorInk !== false) {
                          setColorMode('color');
                        }
                      }}
                      className={`p-3 rounded-xl border text-left flex flex-col transition ${
                        consumablesStatus?.hasColorInk === false
                          ? 'border-stone-200 bg-stone-100/70 text-stone-400 cursor-not-allowed opacity-75'
                          : colorMode === 'color'
                          ? 'border-2 border-orange-600 bg-orange-50/40 text-stone-900 shadow-xs ring-1 ring-orange-500/20'
                          : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className={`font-bold text-xs sm:text-sm ${consumablesStatus?.hasColorInk === false ? 'text-stone-400' : 'text-orange-600'}`}>
                          {t.colorPrintTitle}
                        </span>
                        {consumablesStatus?.hasColorInk === false ? (
                          <span className="text-[9px] bg-amber-100 text-amber-900 font-bold px-1.5 py-0.5 rounded border border-amber-200">
                            {t.colorRefilling}
                          </span>
                        ) : (
                          colorMode === 'color' && <CheckCircle2 className="w-4 h-4 text-orange-600" />
                        )}
                      </div>
                      <span className={`text-base font-extrabold ${consumablesStatus?.hasColorInk === false ? 'text-stone-400' : 'text-orange-600'}`}>
                        ₹{shop?.pricing.colorPerPage}{t.perPage}
                      </span>
                      <span className="text-[10px] text-stone-500 mt-0.5">
                        {consumablesStatus?.hasColorInk === false ? t.colorRefilling : t.colorDesc}
                      </span>
                    </button>
                  </div>

                  {consumablesStatus?.hasColorInk === false && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                      <span className="text-[11px] leading-relaxed">
                        {t.colorEmptyNote}
                      </span>
                    </div>
                  )}
                </div>

                {/* 2. Number of Copies */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-stone-900 uppercase tracking-wider">
                      {t.sec3Copies.replace('3.', '2.')}
                    </label>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 5, 10].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCopies(preset)}
                          className={`text-[11px] px-2 py-0.5 rounded-md font-bold transition ${
                            copies === preset
                              ? 'bg-orange-600 text-white shadow-xs'
                              : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between bg-[#FAF8F5] border border-stone-200 rounded-xl p-1.5">
                    <button
                      type="button"
                      onClick={() => setCopies((c) => Math.max(1, c - 1))}
                      className="w-11 h-11 rounded-lg bg-white hover:bg-stone-100 text-stone-800 border border-stone-200 font-bold text-xl flex items-center justify-center transition active:scale-95 shadow-2xs"
                    >
                      -
                    </button>
                    <div className="flex flex-col items-center">
                      <span className="text-lg font-extrabold text-stone-900">{copies}</span>
                      <span className="text-[10px] text-stone-500 font-medium">
                        {copies === 1 ? t.copyWord : t.copiesWord}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCopies((c) => c + 1)}
                      className="w-11 h-11 rounded-lg bg-white hover:bg-stone-100 text-stone-800 border border-stone-200 font-bold text-xl flex items-center justify-center transition active:scale-95 shadow-2xs"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Collapsible Dropdown for Secondary Print Preferences */}
                <div className="border border-stone-200 rounded-xl overflow-hidden bg-[#FAF8F5]">
                  <button
                    type="button"
                    onClick={() => setShowMoreOptions((v) => !v)}
                    className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-stone-100/70 transition"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-orange-600 flex-shrink-0" />
                        <span>{showMoreOptions ? t.lessOptionsBtn : t.moreOptionsBtn}</span>
                      </span>
                      <span className="text-[11px] text-stone-500 truncate">
                        {sides === 'double' ? t.bothSides : t.oneSide} •{' '}
                        {pageRange === 'all' ? t.allPagesShort : `${t.customPagesShort}: ${customRange || '-'}`} •{' '}
                        {pagesPerSheet} {t.perSheetShort} • {paperSize}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-stone-500 flex-shrink-0 transition-transform duration-200 ${
                        showMoreOptions ? 'rotate-180 text-orange-600' : ''
                      }`}
                    />
                  </button>

                  {showMoreOptions && (
                    <div className="px-3.5 pb-3.5 pt-3 border-t border-stone-200 bg-white flex flex-col gap-4">
                      {/* Print Sides */}
                      <div>
                        <label className="text-xs font-bold text-stone-900 uppercase tracking-wider block mb-2">
                          {t.sec2Sides.replace('2. ', '')}
                        </label>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSides('double')}
                            className={`p-2.5 rounded-xl border text-left flex flex-col transition ${
                              sides === 'double'
                                ? 'border-2 border-orange-600 bg-orange-50/40 text-stone-900 shadow-xs ring-1 ring-orange-500/20'
                                : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-[#FAF8F5]'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="font-bold text-xs">{t.bothSides}</span>
                              {sides === 'double' && <CheckCircle2 className="w-4 h-4 text-orange-600" />}
                            </div>
                            <span className="text-[11px] font-semibold text-stone-700">
                              {Math.ceil(getSelectedPageCount() / 2)} {t.sheetsCountWord}
                            </span>
                            <span className="text-[10px] text-stone-500">{t.bothSidesDesc}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSides('single')}
                            className={`p-2.5 rounded-xl border text-left flex flex-col transition ${
                              sides === 'single'
                                ? 'border-2 border-orange-600 bg-orange-50/40 text-stone-900 shadow-xs ring-1 ring-orange-500/20'
                                : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-[#FAF8F5]'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="font-bold text-xs">{t.oneSide}</span>
                              {sides === 'single' && <CheckCircle2 className="w-4 h-4 text-orange-600" />}
                            </div>
                            <span className="text-[11px] font-semibold text-stone-700">
                              {getSelectedPageCount()} {t.sheetsCountWord}
                            </span>
                            <span className="text-[10px] text-stone-500">{t.oneSideDesc}</span>
                          </button>
                        </div>
                      </div>

                      {/* Page Range Selection (if document > 1 page) */}
                      {fileInfo.pageCount > 1 && (
                        <div>
                          <label className="text-xs font-bold text-stone-900 uppercase tracking-wider block mb-2">
                            {t.sec4Pages} ({getSelectedPageCount()} / {fileInfo.pageCount})
                          </label>
                          <div className="grid grid-cols-2 gap-2 mb-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPageRange('all');
                                setCustomRange('');
                              }}
                              className={`py-2 px-3 rounded-xl border text-center text-xs font-bold transition ${
                                pageRange === 'all'
                                  ? 'border-orange-600 bg-orange-600 text-white shadow-xs'
                                  : 'border-stone-200 bg-stone-100 text-stone-700 hover:bg-stone-200'
                              }`}
                            >
                              {t.allPagesBtn} (1-{fileInfo.pageCount})
                            </button>

                            <button
                              type="button"
                              onClick={() => setPageRange('custom')}
                              className={`py-2 px-3 rounded-xl border text-center text-xs font-bold transition ${
                                pageRange === 'custom'
                                  ? 'border-orange-600 bg-orange-600 text-white shadow-xs'
                                  : 'border-stone-200 bg-stone-100 text-stone-700 hover:bg-stone-200'
                              }`}
                            >
                              {t.customRangeBtn}
                            </button>
                          </div>

                          {pageRange === 'custom' && (
                            <div className="flex flex-col gap-2">
                              <input
                                type="text"
                                placeholder={`${t.customPlaceholder} (max ${fileInfo.pageCount})`}
                                value={customRange}
                                onChange={(e) => setCustomRange(e.target.value)}
                                className="bg-white border border-stone-300 focus:border-orange-600 rounded-xl px-3 py-2 text-xs text-stone-900 outline-none shadow-2xs"
                              />
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setCustomRange(`1-${Math.min(5, fileInfo.pageCount)}`)}
                                  className="text-[10px] bg-stone-100 hover:bg-stone-200 text-stone-700 px-2 py-0.5 rounded border border-stone-200 font-semibold"
                                >
                                  {t.firstNPages} {Math.min(5, fileInfo.pageCount)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const odds: number[] = [];
                                    for (let i = 1; i <= fileInfo.pageCount; i += 2) odds.push(i);
                                    setCustomRange(odds.join(', '));
                                  }}
                                  className="text-[10px] bg-stone-100 hover:bg-stone-200 text-stone-700 px-2 py-0.5 rounded border border-stone-200 font-semibold"
                                >
                                  {t.oddPages}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const evens: number[] = [];
                                    for (let i = 2; i <= fileInfo.pageCount; i += 2) evens.push(i);
                                    setCustomRange(evens.join(', '));
                                  }}
                                  className="text-[10px] bg-stone-100 hover:bg-stone-200 text-stone-700 px-2 py-0.5 rounded border border-stone-200 font-semibold"
                                >
                                  {t.evenPages}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Pages Per Sheet (N-Up Layout) */}
                      <div>
                        <label className="text-xs font-bold text-stone-900 uppercase tracking-wider block mb-2">
                          {t.sec5PerSheet}
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { count: 1 as const, label: t.sheet1Label, sub: t.sheet1Sub },
                            { count: 2 as const, label: t.sheet2Label, sub: t.sheet2Sub },
                            { count: 4 as const, label: t.sheet4Label, sub: t.sheet4Sub },
                          ].map((item) => (
                            <button
                              key={item.count}
                              type="button"
                              onClick={() => setPagesPerSheet(item.count)}
                              className={`p-2 rounded-xl border text-center transition ${
                                pagesPerSheet === item.count
                                  ? 'border-2 border-orange-600 bg-orange-50/40 text-stone-900 shadow-xs ring-1 ring-orange-500/20'
                                  : 'border border-stone-200 bg-white text-stone-600 hover:bg-[#FAF8F5]'
                              }`}
                            >
                              <span className="font-bold text-xs block">{item.label}</span>
                              <span className="text-[10px] text-stone-500">{item.sub}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Paper Size & Orientation / Rotate */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-stone-100">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-stone-800">{t.sec6PaperSize}</span>
                          <div className="flex items-center gap-1.5">
                            {(['A4', 'A3', 'Legal'] as const).map((size) => (
                              <button
                                key={size}
                                type="button"
                                onClick={() => setPaperSize(size)}
                                className={`text-xs px-2.5 py-1 rounded-lg font-bold transition ${
                                  paperSize === size
                                    ? 'bg-stone-900 text-white shadow-2xs'
                                    : 'text-stone-600 bg-stone-100 hover:bg-stone-200'
                                }`}
                              >
                                {size}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270)}
                            className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1 transition"
                          >
                            <RotateCw className="w-3.5 h-3.5 text-orange-600" />
                            <span>{rotation}°</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setOrientation((o) => (o === 'portrait' ? 'landscape' : 'portrait'))}
                            className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-700 text-xs font-semibold transition capitalize"
                          >
                            {orientation}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Price Calculation Bill Card */}
              <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col gap-2 shadow-sm">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>
                    {t.rateLabel} {pricingDetails.activePages} {t.pageWord} × {copies} {copies === 1 ? t.copyWord : t.copiesWord} @ ₹
                    {pricingDetails.rate}{pricingDetails.duplexExtra > 0 ? ` (+₹${pricingDetails.duplexExtra} ${t.duplexExtraShort})` : ''}{t.perPage}
                  </span>
                  <span className="font-semibold text-stone-800">₹{pricingDetails.grossTotal}.00</span>
                </div>

                {pricingDetails.isBulkDiscountApplied ? (
                  <div className="flex items-center justify-between text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-semibold">
                    <span>
                      {t.bulkDiscountLabel} ({pricingDetails.bulkDiscountPercent}% • {pricingDetails.bulkDiscountThreshold}+ {t.pagesWord})
                    </span>
                    <span>-₹{pricingDetails.discountAmount}.00</span>
                  </div>
                ) : pricingDetails.bulkDiscountThreshold > 0 && pricingDetails.bulkDiscountPercent > 0 ? (
                  <div className="flex items-center justify-between text-[11px] text-orange-700 bg-orange-50/70 border border-orange-200/70 rounded-lg px-2.5 py-1 font-medium">
                    <span>
                      {t.bulkOfferHint} {pricingDetails.bulkDiscountPercent}% OFF ({pricingDetails.bulkDiscountThreshold}+ {t.pagesWord})
                    </span>
                    <span className="font-mono text-[10px] text-orange-600">
                      {pricingDetails.totalPrintedPages}/{pricingDetails.bulkDiscountThreshold}
                    </span>
                  </div>
                ) : null}

                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>{t.paperUsedLabel}</span>
                  <span className="text-stone-800 font-medium">
                    {pricingDetails.sheetCount} {pricingDetails.sheetCount === 1 ? t.sheetCountWord : t.sheetsCountWord} ({paperSize})
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                  <span className="font-bold text-sm text-stone-800">{t.totalPayableLabel}</span>
                  <div className="flex items-baseline gap-2">
                    {pricingDetails.isBulkDiscountApplied && (
                      <span className="text-sm font-semibold text-stone-400 line-through">
                        ₹{pricingDetails.grossTotal}.00
                      </span>
                    )}
                    <span className="font-black text-2xl text-stone-900">₹{pricingDetails.total}.00</span>
                  </div>
                </div>
              </div>

              {/* Simplified Two-Choice Payment Section (Online UPI OR Cash Only at Counter) */}
              <div className="flex flex-col gap-2.5">
                <p className="text-xs text-stone-500 font-bold text-center uppercase tracking-wider">
                  {shop?.paymentProvider === 'cash' ? t.cashOnlyTitle : t.payOnlineTitle}
                </p>

                {consumablesStatus?.isPausedForRefill ? (
                  <div className="w-full bg-amber-50 border border-amber-300 text-amber-900 font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 cursor-not-allowed text-xs sm:text-sm">
                    <Lock className="w-4 h-4 text-amber-700" />
                    <span>{t.tonerPauseTitle}</span>
                  </div>
                ) : shop?.paymentProvider === 'cash' ? (
                  <>
                    <button
                      type="button"
                      disabled={isProcessingPayment}
                      onClick={handlePayCash}
                      className="w-full bg-orange-600 hover:bg-orange-700 text-white font-black py-4 px-4 rounded-xl shadow-lg shadow-orange-600/25 flex items-center justify-between gap-2 active:scale-[0.98] transition text-base disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2">
                        <Banknote className="w-5 h-5 flex-shrink-0" />
                        <span>{t.payCashBtn} (₹{estimatedPrice})</span>
                      </span>
                      <span className="text-[11px] font-bold bg-white/20 px-2.5 py-0.5 rounded-md">
                        {t.cashBadge}
                      </span>
                    </button>
                    <p className="text-[11px] text-stone-500 text-center leading-tight">
                      {t.cashHint}
                    </p>
                  </>
                ) : (
                  <>
                    {/* Choice 1: Pay Online via UPI */}
                    <button
                      disabled={isProcessingPayment}
                      onClick={() => handlePayUPI('UPI Direct')}
                      className="w-full bg-orange-600 hover:bg-orange-700 text-white font-black py-4 px-4 rounded-xl shadow-lg shadow-orange-600/25 flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-50 text-base tracking-wide"
                    >
                      {isProcessingPayment ? (
                        <>
                          <RefreshCw className="w-5 h-5 animate-spin" />
                          <span>{t.verifyingPay}</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-5 h-5 fill-current" />
                          <span>{t.payOnlinePrimary} (₹{estimatedPrice})</span>
                        </>
                      )}
                    </button>

                    {/* Quick App Shortcuts Row */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        disabled={isProcessingPayment}
                        onClick={() => handlePayUPI('PhonePe')}
                        className="py-2 rounded-lg bg-white border border-stone-200 hover:bg-[#FAF8F5] text-stone-800 font-bold text-[11px] transition active:scale-95 disabled:opacity-50"
                      >
                        PhonePe
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingPayment}
                        onClick={() => handlePayUPI('GPay')}
                        className="py-2 rounded-lg bg-white border border-stone-200 hover:bg-[#FAF8F5] text-stone-800 font-bold text-[11px] transition active:scale-95 disabled:opacity-50"
                      >
                        GPay
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingPayment}
                        onClick={() => handlePayUPI('Paytm')}
                        className="py-2 rounded-lg bg-white border border-stone-200 hover:bg-[#FAF8F5] text-stone-800 font-bold text-[11px] transition active:scale-95 disabled:opacity-50"
                      >
                        Paytm
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingPayment}
                        onClick={() => handlePayUPI('UPI QR')}
                        className="py-2 rounded-lg bg-white border border-stone-200 hover:bg-[#FAF8F5] text-orange-700 font-bold text-[11px] flex items-center justify-center gap-1 transition active:scale-95 disabled:opacity-50"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 my-0.5">
                      <div className="flex-1 h-px bg-stone-200" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{t.orWord}</span>
                      <div className="flex-1 h-px bg-stone-200" />
                    </div>

                    {/* Choice 2: Pay Cash at Counter */}
                    <button
                      type="button"
                      disabled={isProcessingPayment}
                      onClick={handlePayCash}
                      className="w-full bg-stone-900 hover:bg-stone-800 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-between gap-2 active:scale-[0.98] transition text-sm disabled:opacity-50 shadow-sm"
                    >
                      <span className="flex items-center gap-2">
                        <Banknote className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                        <span>{t.payCashBtn} (₹{estimatedPrice})</span>
                      </span>
                      <span className="text-[10px] font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/30 px-2 py-0.5 rounded-md">
                        {t.cashBadge}
                      </span>
                    </button>
                    <p className="text-[11px] text-stone-500 text-center leading-tight">
                      {t.cashHint}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

          {/* ======================================================== */}
          {/* STEP 3: LIVE PRINT STATUS & TICKET (Off-White Minimal)   */}
          {/* ======================================================== */}
          {step === 3 && activeJob && (() => {
            const isCashOrder =
              activeJob.gatewayProvider === 'cash' ||
              (activeJob.paymentMethod || '').toLowerCase().includes('cash');
            const isRejectedToUploaded =
              activeJob.status === 'uploaded' && Boolean(activeJob.errorMessage);
            const isAwaitingApproval =
              activeJob.status === 'under_review' ||
              (activeJob.status === 'uploaded' && !isRejectedToUploaded);

            return (
            <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-7 shadow-sm relative overflow-hidden flex flex-col gap-5">
              {/* Top Ticket Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 text-orange-700 px-3 py-1.5 rounded-lg font-bold text-xs sm:text-sm">
                    {t.ticketWord} {activeJob.ticketNumber || '#032'}
                  </div>

                  {activeJob.status === 'refunded' ? (
                    <span className="text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-md border border-red-200 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                      {t.statusCancelledBadge} (₹{activeJob.totalPrice})
                    </span>
                  ) : activeJob.status === 'failed' ? (
                    <span className="text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-md border border-red-200 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                      {t.statusFailedBadge}
                    </span>
                  ) : isRejectedToUploaded ? (
                    <span className="text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-md border border-red-200 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                      {t.statusDeclinedBadge}
                    </span>
                  ) : isAwaitingApproval ? (
                    <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-300 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      {isCashOrder
                        ? `${t.statusCashWaitBadge} (₹${activeJob.totalPrice})`
                        : `${t.statusWaitBadge} (₹${activeJob.totalPrice})`}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      {isCashOrder
                        ? `${t.statusCashPaidBadge} (₹${activeJob.totalPrice})`
                        : `${t.statusUpiPaidBadge} (₹${activeJob.totalPrice})`}
                    </span>
                  )}
                </div>

                <div className="text-xs text-stone-500 font-mono">
                  {activeJob.status === 'refunded'
                    ? t.trackPrintCancelled
                    : isRejectedToUploaded
                    ? t.trackPaidDeclined
                    : isAwaitingApproval
                    ? t.trackWaitOperator
                    : `${shop?.printerName || t.counterDeskName}`}
                </div>
              </div>

              {/* Responsive 2-Column Split on Tablet/Laptop */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* Left Side: Live Pipeline & Status */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight leading-tight">
                      {activeJob.status === 'refunded'
                        ? t.headingCancelled
                        : activeJob.status === 'failed'
                        ? t.headingFailed
                        : isRejectedToUploaded
                        ? t.headingDeclined
                        : isAwaitingApproval
                        ? isCashOrder
                          ? t.headingCashWait
                          : t.headingUpiWait
                        : activeJob.status === 'completed'
                        ? t.headingComplete
                        : t.headingPrinting}
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1">
                      {activeJob.status === 'refunded'
                        ? activeJob.refundReason || t.subCancelled
                        : activeJob.status === 'failed'
                        ? activeJob.errorMessage || t.subFailed
                        : isRejectedToUploaded
                        ? activeJob.errorMessage
                        : isAwaitingApproval
                        ? isCashOrder
                          ? `${t.subCashWait} (${t.ticketWord} ${activeJob.ticketNumber}, ₹${activeJob.totalPrice})`
                          : t.subUpiWait
                        : t.subPrinting}
                    </p>
                  </div>

                  {isRejectedToUploaded && (
                    <button
                      type="button"
                      onClick={() => {
                        setStep(2);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="self-start inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition"
                    >
                      <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                      <span>{t.chooseAgainBtn}</span>
                    </button>
                  )}

                  {/* Job Specs */}
                  <div className="bg-[#FAF8F5] rounded-xl p-3.5 border border-stone-200 flex flex-col gap-1 text-xs">
                    <div className="font-bold text-stone-900 truncate sm:text-sm">{activeJob.fileName}</div>
                    <div className="text-stone-500 text-[11px] sm:text-xs flex items-center gap-2">
                      <span>{activeJob.pageCount} {t.pagesWord}</span>
                      <span>•</span>
                      <span>{activeJob.copies} {activeJob.copies === 1 ? t.copyWord : t.copiesWord}</span>
                      <span>•</span>
                      <span className="uppercase">{activeJob.colorMode === 'color' ? t.colorLabel : t.bwLabel}</span>
                    </div>
                  </div>

                  {/* Border Divider */}
                  <div className="border-b border-stone-100"></div>

                  {/* Real-time Vertical Status Tracker */}
                  <div className="flex flex-col gap-3 py-1">
                  {/* Item 1 */}
                  <div className="flex items-start gap-3">
                    <div className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 mt-0.5 shadow-2xs">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-stone-900">{t.trackUploaded}</p>
                      <p className="text-[10px] text-stone-500">{t.trackUploadedSub}</p>
                    </div>
                  </div>

                  {/* Item 2 */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 shadow-2xs ${
                        isRejectedToUploaded
                          ? 'bg-red-600 text-white'
                          : isAwaitingApproval
                          ? 'bg-amber-500 text-white animate-pulse'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {isRejectedToUploaded ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : isAwaitingApproval ? (
                        <Clock className="w-3 h-3" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-stone-900">
                        {isRejectedToUploaded
                          ? t.trackPaidDeclined
                          : isAwaitingApproval
                          ? isCashOrder
                            ? `${t.trackPaidCashWait} (₹${activeJob.totalPrice})`
                            : `${t.trackPaidUpiWait} (₹${activeJob.totalPrice})`
                          : isCashOrder
                          ? `${t.trackPaidCashDone} (₹${activeJob.totalPrice})`
                          : `${t.trackPaidUpiDone} (₹${activeJob.totalPrice})`}
                      </p>
                      <p className="text-[10px] text-stone-500">
                        {isRejectedToUploaded
                          ? t.trackDeclinedSub
                          : isAwaitingApproval
                          ? t.trackWaitOperator
                          : isCashOrder
                          ? t.trackConfirmed
                          : t.trackAutoVerified}
                      </p>
                    </div>
                  </div>

                  {/* Item 3: Live Printing Spool */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 shadow-2xs ${
                        activeJob.status === 'refunded' || activeJob.status === 'failed'
                          ? 'bg-red-600 text-white'
                          : isAwaitingApproval || isRejectedToUploaded
                          ? 'bg-stone-200 text-stone-500'
                          : activeJob.status === 'completed'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-orange-600 text-white animate-pulse'
                      }`}
                    >
                      {activeJob.status === 'refunded' || activeJob.status === 'failed' ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : activeJob.status === 'completed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Printer className="w-3 h-3" />
                      )}
                    </div>
                    <div className="text-xs flex-1">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-stone-900">
                          {activeJob.status === 'refunded'
                            ? t.trackPrintCancelled
                            : activeJob.status === 'failed'
                            ? t.trackPrintFailed
                            : isAwaitingApproval || isRejectedToUploaded
                            ? t.trackPrintHold
                            : activeJob.status === 'completed'
                            ? t.trackPrintDone
                            : `${t.trackPrintingNow} ${shop?.printerName || t.counterDeskName}`}
                        </p>
                        <span className={`text-[10px] font-bold ${activeJob.status === 'refunded' || activeJob.status === 'failed' ? 'text-red-600' : isAwaitingApproval || isRejectedToUploaded ? 'text-amber-700' : 'text-orange-600'}`}>
                          {activeJob.status === 'refunded'
                            ? 'CANCELLED'
                            : activeJob.status === 'failed'
                            ? 'RETRY'
                            : isAwaitingApproval || isRejectedToUploaded
                            ? 'WAIT'
                            : activeJob.status === 'completed'
                            ? '100%'
                            : `${activeJob.progressPercent || 35}%`}
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div className="w-full bg-stone-100 rounded h-1.5 mt-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded transition-all duration-500 ${
                            activeJob.status === 'refunded' || activeJob.status === 'failed'
                              ? 'bg-red-500'
                              : isAwaitingApproval || isRejectedToUploaded
                              ? 'bg-amber-400'
                              : activeJob.status === 'completed'
                              ? 'bg-emerald-600'
                              : 'bg-orange-600'
                          }`}
                          style={{
                            width: `${activeJob.status === 'refunded' || activeJob.status === 'completed' ? 100 : isAwaitingApproval || isRejectedToUploaded ? 0 : activeJob.progressPercent || 35}%`,
                          }}
                        ></div>
                      </div>

                      <p className={`text-[10px] font-semibold mt-1 ${activeJob.status === 'refunded' || activeJob.status === 'failed' ? 'text-red-600' : isAwaitingApproval || isRejectedToUploaded ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {activeJob.status === 'refunded'
                          ? `${activeJob.refundReason || t.subCancelled}`
                          : activeJob.status === 'failed'
                          ? activeJob.errorMessage || t.subFailed
                          : isAwaitingApproval || isRejectedToUploaded
                          ? t.trackHoldNote
                          : t.trackSpoolNote}
                      </p>
                    </div>
                  </div>

                  {/* Item 4 */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        activeJob.status === 'refunded'
                          ? 'bg-amber-500 text-white'
                          : activeJob.status === 'completed'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 text-stone-400'
                      }`}
                    >
                      {activeJob.status === 'completed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                    </div>
                    <div className="text-xs">
                      <p className={`font-bold ${activeJob.status === 'refunded' ? 'text-amber-700' : activeJob.status === 'completed' ? 'text-emerald-700' : 'text-stone-500'}`}>
                        {activeJob.status === 'refunded'
                          ? `${t.trackCollectRefund} (₹${activeJob.totalPrice})`
                          : activeJob.status === 'completed'
                          ? t.trackCollectReady
                          : t.trackCollectWait}
                      </p>
                      <p className="text-[10px] text-stone-500">
                        {t.showTicketNote} {activeJob.ticketNumber}
                      </p>
                    </div>
                  </div>
                </div>

                  {/* Auto-Purge Privacy Notice */}
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 text-xs text-emerald-800">
                    <Lock className="w-4 h-4 flex-shrink-0 text-emerald-600" />
                    <span className="text-[11px]">
                      {activeJob.purgedAt ? t.purgedDoneNote : t.purgedPendingNote}
                    </span>
                  </div>
                </div>

                {/* Right Side: Pickup Token Desk & CTAs */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                  {/* Counter Pickup Callout */}
                  <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-5 flex flex-col gap-4 shadow-2xs">
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase tracking-wider block font-bold">
                        {t.yourTokenLabel}
                      </span>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-3xl font-black text-stone-900 tracking-wide">{activeJob.ticketNumber}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeJob.ticketNumber) {
                              navigator.clipboard.writeText(activeJob.ticketNumber);
                              setCopiedToken(true);
                              setTimeout(() => setCopiedToken(false), 2000);
                            }
                          }}
                          className="text-xs bg-white hover:bg-stone-100 text-stone-700 font-semibold px-3 py-1.5 rounded-lg border border-stone-200 transition flex items-center gap-1.5 active:scale-95 shadow-2xs"
                        >
                          {copiedToken ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700 font-bold">{t.copiedBtn}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-stone-400" />
                              <span>{t.copyTokenBtn}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-stone-200/80">
                      <span className="text-[10px] text-stone-500 block font-medium">{t.counterDeskLabel}</span>
                      <span className="text-sm font-bold text-stone-800">{t.counterDeskName}</span>
                      <span className="text-xs text-emerald-700 block font-medium mt-0.5">{t.counterDeskSub}</span>
                    </div>
                  </div>

                  {/* Next Document CTA */}
                  <button
                    onClick={() => {
                      setScannedImages([]);
                      setFileInfo(null);
                      setActiveJob(null);
                      setStep(1);
                    }}
                    className="w-full bg-stone-900 hover:bg-stone-800 text-white font-bold py-3.5 rounded-xl transition text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.printAnotherBtn}</span>
                  </button>
                </div>
              </div>
            </div>
            );
          })()}

        </main>

        {/* DOCKED STICKY BOTTOM CHECKOUT DRAWER (Phone & Tablet only, hidden on Laptop) */}
        {step === 2 && fileInfo && (
          <div className="fixed bottom-0 left-0 right-0 max-w-md sm:max-w-2xl md:max-w-3xl lg:hidden mx-auto bg-white/95 backdrop-blur-md border-t border-stone-200 p-3.5 sm:px-6 z-40 shadow-xl flex items-center justify-between gap-3">
            <div className="flex flex-col">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] text-stone-500 font-medium">{t.totalShort}</span>
                <span className="text-xl font-black text-stone-900">₹{estimatedPrice}.00</span>
                {pricingDetails.isBulkDiscountApplied && (
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                    -{pricingDetails.bulkDiscountPercent}%
                  </span>
                )}
              </div>
              <span className="text-[10px] text-stone-500 font-mono">
                {pricingDetails.activePages} {t.pageWord} • {pricingDetails.sheetCount} {pricingDetails.sheetCount === 1 ? t.sheetCountWord : t.sheetsCountWord}
              </span>
            </div>

            {consumablesStatus?.isPausedForRefill ? (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-1.5 text-xs cursor-not-allowed">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>{t.resumesSoon}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isProcessingPayment}
                  onClick={handlePayCash}
                  title={t.payCashBtn}
                  className={`${
                    shop?.paymentProvider === 'cash'
                      ? 'bg-orange-600 hover:bg-orange-700 px-4'
                      : 'bg-stone-900 hover:bg-stone-800 px-3'
                  } text-white font-bold py-2.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5 text-xs active:scale-95 transition disabled:opacity-50`}
                >
                  <Banknote className="w-4 h-4 text-emerald-300" />
                  <span>{shop?.paymentProvider === 'cash' ? `${t.cashShort} ₹${estimatedPrice}` : t.cashShort}</span>
                </button>
                {shop?.paymentProvider !== 'cash' && (
                  <button
                    type="button"
                    disabled={isProcessingPayment}
                    onClick={() => handlePayUPI('UPI Direct')}
                    className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 px-3.5 rounded-xl shadow-md shadow-orange-600/20 flex items-center justify-center gap-1.5 text-xs sm:text-sm active:scale-95 transition disabled:opacity-50"
                  >
                    {isProcessingPayment ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{t.waitShort}</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4 fill-current" />
                        <span>{t.payShort} ₹{estimatedPrice}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Persistent Bottom Bar (Step 1 and Step 3) */}
        {step !== 2 && (
          <footer className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white/95 backdrop-blur-md border-t border-stone-200 p-3 flex items-center justify-between text-xs text-stone-500 z-30 shadow-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              <span className="font-semibold text-stone-700">{t.footerBrand}</span>
            </div>

            <span className="text-[11px] text-emerald-700 font-semibold">
              {t.footerVerified}
            </span>
          </footer>
        )}

        {/* Dynamic UPI QR Code & Intent Modal */}
        {upiModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white border border-stone-200 w-full max-w-sm rounded-2xl p-6 shadow-2xl flex flex-col items-center text-center relative text-stone-900 max-h-[92vh] overflow-y-auto">
              <button
                onClick={() => setUpiModal(null)}
                className="absolute top-4 right-4 text-stone-400 hover:text-stone-800 p-1 text-sm font-bold"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-orange-50 text-orange-700 text-xs font-bold mb-3 border border-orange-200">
                {t.ticketWord} {upiModal.ticketNumber}
              </div>

              <h3 className="font-bold text-xl text-stone-900">{t.scanPayTitle}</h3>
              <p className="text-xs text-stone-500 mt-1 mb-2">
                {t.payToLabel} <span className="text-stone-800 font-bold">{upiModal.payeeName}</span>
              </p>
              {upiModal.upiId && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-stone-200 text-[11px] text-stone-700 font-mono mb-3">
                  <span>{upiModal.upiId}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(upiModal.upiId);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 1800);
                    }}
                    className="text-orange-600 font-sans font-bold hover:underline flex items-center gap-0.5 ml-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedToken ? t.copiedBtn : t.copyBtn}</span>
                  </button>
                </div>
              )}

              {/* Dynamic QR Code Frame */}
              <div className="p-2 bg-white rounded-xl shadow-md border-2 border-orange-500 mb-3">
                {upiModal.upiQrDataUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={upiModal.upiQrDataUrl}
                    alt="Scan UPI QR"
                    className="w-48 h-48 object-contain"
                  />
                ) : (
                  <div className="w-48 h-48 bg-stone-100 animate-pulse rounded-lg"></div>
                )}
              </div>

              <div className="bg-[#FAF8F5] border border-stone-200 rounded-lg px-4 py-2 w-full flex items-center justify-between mb-3 text-xs">
                <span className="text-stone-600">{t.totalPayableLabel}</span>
                <span className="text-lg font-black text-stone-900">₹{Number(upiModal.amount).toFixed(2)}</span>
              </div>

              {upiModal.provider === 'notification_listener' && activeJob?.status !== 'under_review' && (
                <div className="w-full mb-3 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-semibold flex items-center gap-2 text-left">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping flex-shrink-0"></span>
                  <span>{t.soundboxAutoHint}</span>
                </div>
              )}

              {(upiModal.provider === 'paytm_business' ||
                upiModal.provider === 'phonepe_pg' ||
                upiModal.provider === 'upi_gateway_remote') &&
                activeJob?.status !== 'under_review' && (
                <div className="w-full mb-3 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-semibold flex items-center gap-2 text-left">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping flex-shrink-0"></span>
                  <span>Auto-verifying payment every 3 seconds — print starts automatically once paid.</span>
                </div>
              )}

              {/* UPI Gateway Order Meta & Action Buttons */}
              <div className="w-full flex flex-col gap-2 mb-3">
                {upiModal.paymentUrl ? (
                  <a
                    href={upiModal.paymentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs py-2.5 rounded-lg transition flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <span>{t.openGatewayBtn}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={upiModal.upiLink}
                      className="bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-800 font-bold text-xs py-2.5 px-2 rounded-lg transition flex items-center justify-center gap-1 shadow-2xs"
                    >
                      <span>{t.openUpiAppBtn}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-stone-500" />
                    </a>
                    <a
                      href={upiModal.upiQrDataUrl}
                      download={`autoprints_${upiModal.ticketNumber.replace('#', '')}_qr.png`}
                      className="bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-800 font-bold text-xs py-2.5 px-2 rounded-lg transition flex items-center justify-center gap-1 shadow-2xs"
                    >
                      <QrCode className="w-3.5 h-3.5 text-orange-600" />
                      <span>{t.saveQrBtn}</span>
                    </a>
                  </div>
                )}

                {activeJob?.status === 'under_review' ? (
                  <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-left">
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-xs mb-1">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                      <span>{t.utrWaitTitle}</span>
                    </div>
                    <p className="text-[11px] text-amber-700 leading-relaxed">
                      UTR <strong className="font-mono">{activeJob.utr}</strong> {t.utrWaitDesc}
                    </p>
                  </div>
                ) : (
                  <>
                    {upiModal.provider !== 'direct_upi' && (
                      <button
                        disabled={isProcessingPayment}
                        onClick={handleCheckGatewayStatusNow}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 rounded-lg shadow-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {isProcessingPayment ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>{t.checkingBtn}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.checkPaidBtn}</span>
                          </>
                        )}
                      </button>
                    )}

                    {/* 12-Digit UTR Submission Form (Primary for Direct UPI; collapsible backup for auto-verify gateways) */}
                    {upiModal.provider === 'direct_upi' || upiModal.provider === 'notification_listener' ? (
                      <form onSubmit={handleSubmitUtr} className="mt-2 pt-3 border-t border-stone-200 text-left">
                        <label className="block text-[11px] font-bold text-stone-700 mb-1.5">
                          {upiModal.provider === 'direct_upi' ? t.utrAskDirect : t.utrAskManual}
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={12}
                            value={utrInput}
                            onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ''))}
                            placeholder={t.utrExample}
                            className="flex-1 bg-[#FAF8F5] border border-stone-300 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-stone-900 focus:outline-none focus:border-orange-600"
                          />
                          <button
                            type="submit"
                            disabled={isProcessingPayment || utrInput.length !== 12}
                            className="bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 text-white font-bold text-xs px-3 py-2 rounded-lg transition whitespace-nowrap"
                          >
                            {t.utrSubmitBtn}
                          </button>
                        </div>
                        <p className="text-[10px] text-stone-500 mt-1.5 leading-snug">
                          {t.utrCantFindHint}
                        </p>
                        {activeJob?.errorMessage && !utrError && (
                          <p className="text-[11px] text-red-600 font-medium mt-1.5">{activeJob.errorMessage}</p>
                        )}
                        {utrError && (
                          <p className="text-[11px] text-red-600 font-medium mt-1.5">{utrError}</p>
                        )}
                      </form>
                    ) : (
                      <details className="mt-2 pt-2.5 border-t border-stone-200 text-left">
                        <summary className="text-[11px] font-semibold text-stone-500 cursor-pointer hover:text-stone-800 select-none">
                          Paid already &amp; waiting? Submit 12-digit UTR manually
                        </summary>
                        <form onSubmit={handleSubmitUtr} className="mt-2">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={12}
                              value={utrInput}
                              onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ''))}
                              placeholder={t.utrExample}
                              className="flex-1 bg-[#FAF8F5] border border-stone-300 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-stone-900 focus:outline-none focus:border-orange-600"
                            />
                            <button
                              type="submit"
                              disabled={isProcessingPayment || utrInput.length !== 12}
                              className="bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 text-white font-bold text-xs px-3 py-2 rounded-lg transition whitespace-nowrap"
                            >
                              {t.utrSubmitBtn}
                            </button>
                          </div>
                          {activeJob?.errorMessage && !utrError && (
                            <p className="text-[11px] text-red-600 font-medium mt-1.5">{activeJob.errorMessage}</p>
                          )}
                          {utrError && (
                            <p className="text-[11px] text-red-600 font-medium mt-1.5">{utrError}</p>
                          )}
                        </form>
                      </details>
                    )}
                  </>
                )}
              </div>

              <p className="text-[10px] text-stone-400">
                Ref: {upiModal.orderNo} • UPI Gateway Verified
              </p>
            </div>
          </div>
        )}

        {/* Document Preview Modal */}
        {fileInfo && (
          <DocumentPreviewModal
            isOpen={isPreviewOpen}
            onClose={() => setIsPreviewOpen(false)}
            fileName={fileInfo.fileName}
            fileUrl={fileInfo.fileUrl}
            pageCount={fileInfo.pageCount}
          />
        )}

      </div>
    </div>
  );
}
