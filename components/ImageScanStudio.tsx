'use client';

import React, { useState } from 'react';
import {
  Camera,
  Plus,
  RotateCw,
  Trash2,
  ArrowLeft,
  ArrowRight,
  LayoutGrid,
  CreditCard,
  FileImage,
  Grid2x2,
  Grid3x3,
  BookOpen,
  Users,
  Maximize2,
  RefreshCw,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import {
  estimatePdfPageCount,
  ImageFilterMode,
  ImageFitMode,
  ImageLayoutMode,
  ScannedImageItem,
} from '@/lib/imagePdfBuilder';

interface ImageScanStudioProps {
  images: ScannedImageItem[];
  layoutMode: ImageLayoutMode;
  fitMode: ImageFitMode;
  filterMode: ImageFilterMode;
  scalePercent: number;
  isBuilding: boolean;
  onAddFiles: (files: FileList) => void;
  onUpdateImages: (next: ScannedImageItem[]) => void;
  onChangeLayout: (mode: ImageLayoutMode) => void;
  onChangeFit: (fit: ImageFitMode) => void;
  onChangeFilter: (filter: ImageFilterMode) => void;
  onChangeScale: (pct: number) => void;
  onConfirmBuildPdf: () => void;
  onClearAll: () => void;
}

const LAYOUT_OPTIONS: Array<{
  id: ImageLayoutMode;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'single_full', label: 'Full Page', desc: '1 per A4 sheet', icon: FileImage },
  { id: 'id_card_dual', label: 'ID Card (F+B)', desc: 'Aadhaar / PAN on 1 sheet', icon: CreditCard },
  { id: 'collage_2up', label: '2-Up Portrait', desc: '2 stacked per sheet', icon: LayoutGrid },
  { id: 'collage_2up_landscape', label: 'Book / Slides', desc: '2 side-by-side landscape', icon: BookOpen },
  { id: 'collage_4up', label: '4-Up Collage', desc: '2×2 grid per sheet', icon: Grid2x2 },
  { id: 'collage_6up', label: '6-Up Collage', desc: '2×3 grid per sheet', icon: Grid3x3 },
  { id: 'collage_9up', label: '9-Up Grid', desc: '3×3 photos per sheet', icon: Grid3x3 },
  { id: 'passport_grid', label: 'Passport Grid', desc: '8 copies per sheet', icon: Users },
  { id: 'stamp_grid', label: 'Mini Stamp Grid', desc: '16 copies per sheet', icon: Users },
];

export function ImageScanStudio({
  images,
  layoutMode,
  fitMode,
  filterMode,
  scalePercent,
  isBuilding,
  onAddFiles,
  onUpdateImages,
  onChangeLayout,
  onChangeFit,
  onChangeFilter,
  onChangeScale,
  onConfirmBuildPdf,
  onClearAll,
}: ImageScanStudioProps) {
  const [previewSheetIdx, setPreviewSheetIdx] = useState(0);
  const [showResizeOptions, setShowResizeOptions] = useState(false);

  const totalSheets = Math.max(1, estimatePdfPageCount(images.length, layoutMode));
  const safeSheetIdx = Math.min(previewSheetIdx, totalSheets - 1);

  const rotateItem = (id: string) => {
    onUpdateImages(
      images.map((item) =>
        item.id === id
          ? { ...item, rotationDeg: ((item.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270 }
          : item
      )
    );
  };

  const removeItem = (id: string) => {
    const next = images.filter((item) => item.id !== id);
    if (next.length === 0) {
      onClearAll();
      return;
    }
    onUpdateImages(next);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onUpdateImages(copy);
  };

  // Compute images shown on the currently previewed A4 sheet
  const getImagesForPreviewSheet = (): ScannedImageItem[] => {
    if (layoutMode === 'id_card_dual' || layoutMode === 'collage_2up' || layoutMode === 'collage_2up_landscape') {
      return images.slice(safeSheetIdx * 2, safeSheetIdx * 2 + 2);
    }
    if (layoutMode === 'collage_4up') {
      return images.slice(safeSheetIdx * 4, safeSheetIdx * 4 + 4);
    }
    if (layoutMode === 'collage_6up') {
      return images.slice(safeSheetIdx * 6, safeSheetIdx * 6 + 6);
    }
    if (layoutMode === 'collage_9up') {
      return images.slice(safeSheetIdx * 9, safeSheetIdx * 9 + 9);
    }
    const single = images[safeSheetIdx] || images[0];
    return single ? [single] : [];
  };

  const sheetImages = getImagesForPreviewSheet();
  const objFitClass = fitMode === 'cover' ? 'object-cover' : 'object-contain';
  const previewCssFilter =
    filterMode === 'scan_bw'
      ? 'grayscale(100%) contrast(155%) brightness(112%)'
      : filterMode === 'high_contrast'
      ? 'contrast(124%) brightness(106%)'
      : undefined;

  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col gap-5">
      {/* Hidden multi-image & camera inputs for adding more pages */}
      <input
        id="studio-gallery-input"
        type="file"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.webp,.heic,.heif,.bmp,.gif,.avif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        id="studio-camera-input"
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Header + Add More Pages Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-base sm:text-lg text-stone-900">
              Scan &amp; Photo Layout Studio
            </h3>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200">
              {images.length} {images.length === 1 ? 'photo' : 'photos'} → {totalSheets} A4{' '}
              {totalSheets === 1 ? 'sheet' : 'sheets'}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Add more pages, pick ID card / collage layout, and resize before printing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="studio-camera-input"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer active:scale-95 transition"
          >
            <Camera className="w-3.5 h-3.5 text-orange-400" />
            <span>+ Scan Next Page</span>
          </label>

          <label
            htmlFor="studio-gallery-input"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-800 text-xs font-bold cursor-pointer active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add More Photos</span>
          </label>

          <button
            type="button"
            onClick={onClearAll}
            className="px-2.5 py-2 rounded-xl text-xs font-semibold text-stone-500 hover:text-red-600 hover:bg-red-50 transition"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls Column */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 1. Captured Pages Strip */}
          <div>
            <label className="text-xs font-bold text-stone-900 uppercase tracking-wider block mb-2">
              1. Pages Added ({images.length})
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {images.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-2 flex flex-col gap-2"
                >
                  <div className="relative h-24 bg-white border border-stone-200 rounded-lg overflow-hidden flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.dataUrl}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain transition-transform"
                      style={{ transform: `rotate(${item.rotationDeg}deg)` }}
                    />
                    <span className="absolute top-1 left-1 text-[10px] font-bold bg-stone-900/80 text-white px-1.5 py-0.5 rounded">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="p-1 rounded hover:bg-stone-200 disabled:opacity-30 text-stone-600"
                        title="Move earlier"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="p-1 rounded hover:bg-stone-200 disabled:opacity-30 text-stone-600"
                        title="Move later"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => rotateItem(item.id)}
                        className="p-1 rounded hover:bg-stone-200 text-orange-600"
                        title="Rotate 90°"
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="p-1 rounded hover:bg-red-100 text-red-600"
                        title="Remove photo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Document Type / Collage Layout Dropdown + Quick Presets */}
          <div>
            <label htmlFor="studio-layout-select" className="text-xs font-bold text-stone-900 uppercase tracking-wider block mb-2">
              2. Document Type / Print Layout
            </label>
            <div className="grid grid-cols-3 gap-2 mb-2.5">
              {LAYOUT_OPTIONS.filter((o) =>
                o.id === 'single_full' || o.id === 'id_card_dual' || o.id === 'passport_grid'
              ).map((opt) => {
                const Icon = opt.icon;
                const active = layoutMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeLayout(opt.id);
                      setPreviewSheetIdx(0);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1 ${
                      active
                        ? 'border-2 border-orange-600 bg-orange-50/50 text-stone-900 shadow-2xs'
                        : 'border-stone-200 bg-white hover:bg-[#FAF8F5] text-stone-700'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-orange-600' : 'text-stone-500'}`} />
                    <span className="text-xs font-bold leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <select
                id="studio-layout-select"
                value={layoutMode}
                onChange={(e) => {
                  onChangeLayout(e.target.value as ImageLayoutMode);
                  setPreviewSheetIdx(0);
                }}
                className="w-full appearance-none bg-[#FAF8F5] border border-stone-200 focus:border-orange-600 rounded-xl px-3.5 py-2.5 pr-9 text-xs font-bold text-stone-800 outline-none cursor-pointer"
              >
                {LAYOUT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.desc}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-stone-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* 3. Resize, Crop & Filter Preferences (Collapsible Dropdown) */}
          <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowResizeOptions((v) => !v)}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-stone-100/70 transition"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-orange-600 flex-shrink-0" />
                  <span>Adjust Size, Crop &amp; Scan Filter</span>
                </span>
                <span className="text-[11px] text-stone-500 truncate">
                  Size: {scalePercent}% • {fitMode === 'contain' ? 'Fit Whole Image' : 'Fill / Crop'} •{' '}
                  {filterMode === 'scan_bw'
                    ? 'Doc Scan B&W'
                    : filterMode === 'high_contrast'
                    ? 'Crisp Color'
                    : 'Original'}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-stone-500 flex-shrink-0 transition-transform duration-200 ${
                  showResizeOptions ? 'rotate-180 text-orange-600' : ''
                }`}
              />
            </button>

            {showResizeOptions && (
              <div className="px-3.5 pb-3.5 pt-3 border-t border-stone-200 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-stone-900">
                    Image Size on Paper: {scalePercent}%
                  </label>
                  <div className="flex items-center gap-1">
                    {[50, 75, 100].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeScale(preset)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          scalePercent === preset
                            ? 'bg-orange-600 text-white border-orange-600'
                            : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="range"
                  min={30}
                  max={100}
                  step={5}
                  value={scalePercent}
                  onChange={(e) => onChangeScale(Number(e.target.value))}
                  className="w-full accent-orange-600 cursor-pointer"
                />

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/80">
                  <span className="text-[11px] font-semibold text-stone-600">Crop / Fit Behavior:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeFit('contain')}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                        fitMode === 'contain'
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      Fit Whole Image
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeFit('cover')}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                        fitMode === 'cover'
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      Fill / Crop Slot
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-stone-200/80">
                  <span className="text-[11px] font-semibold text-stone-600 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                    Document Clarity Filter:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'original' as const, label: 'Original' },
                      { id: 'scan_bw' as const, label: 'Doc Scan B&W' },
                      { id: 'high_contrast' as const, label: 'Crisp Color' },
                    ].map((flt) => (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => onChangeFilter(flt.id)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                          filterMode === flt.id
                            ? 'bg-orange-600 text-white border-orange-600'
                            : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {flt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Live A4 Preview Column */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="bg-stone-100/80 border border-stone-200 rounded-2xl p-4 flex flex-col items-center">
            <div className="flex items-center justify-between w-full mb-2 text-[11px] font-bold text-stone-600">
              <span>
                Live Print Preview ({layoutMode === 'collage_2up_landscape' ? 'A4 Landscape' : 'A4 Portrait'})
              </span>
              <span className="text-orange-600">
                Sheet {safeSheetIdx + 1} of {totalSheets}
              </span>
            </div>

            {/* Simulated A4 Paper */}
            <div
              className={`bg-white rounded-md shadow-md border border-stone-300 p-2.5 flex items-center justify-center overflow-hidden ${
                layoutMode === 'collage_2up_landscape'
                  ? 'w-64 sm:w-72 aspect-[1.414/1]'
                  : 'w-52 sm:w-56 aspect-[1/1.414]'
              }`}
            >
              {layoutMode === 'single_full' && sheetImages[0] && (
                <div className="w-full h-full flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sheetImages[0].dataUrl}
                    alt={sheetImages[0].name}
                    className={`${objFitClass} transition-all`}
                    style={{
                      width: `${scalePercent}%`,
                      height: `${scalePercent}%`,
                      transform: `rotate(${sheetImages[0].rotationDeg}deg)`,
                      filter: previewCssFilter,
                    }}
                  />
                </div>
              )}

              {layoutMode === 'id_card_dual' && (
                <div className="w-full h-full flex flex-col items-center justify-start pt-3 gap-3">
                  {sheetImages.map((imgItem) => (
                    <div
                      key={imgItem.id}
                      className="w-[68%] aspect-[1.58/1] border border-dashed border-stone-300 rounded flex items-center justify-center overflow-hidden bg-[#FAF8F5]/50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgItem.dataUrl}
                        alt={imgItem.name}
                        className={objFitClass}
                        style={{
                          width: `${scalePercent}%`,
                          height: `${scalePercent}%`,
                          transform: `rotate(${imgItem.rotationDeg}deg)`,
                          filter: previewCssFilter,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {layoutMode === 'collage_2up' && (
                <div className="w-full h-full grid grid-rows-2 gap-2">
                  {sheetImages.map((imgItem) => (
                    <div
                      key={imgItem.id}
                      className="w-full h-full border border-stone-100 rounded flex items-center justify-center overflow-hidden"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgItem.dataUrl}
                        alt={imgItem.name}
                        className={objFitClass}
                        style={{
                          width: `${scalePercent}%`,
                          height: `${scalePercent}%`,
                          transform: `rotate(${imgItem.rotationDeg}deg)`,
                          filter: previewCssFilter,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {layoutMode === 'collage_2up_landscape' && (
                <div className="w-full h-full grid grid-cols-2 gap-2">
                  {sheetImages.map((imgItem) => (
                    <div
                      key={imgItem.id}
                      className="w-full h-full border border-stone-100 rounded flex items-center justify-center overflow-hidden"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgItem.dataUrl}
                        alt={imgItem.name}
                        className={objFitClass}
                        style={{
                          width: `${scalePercent}%`,
                          height: `${scalePercent}%`,
                          transform: `rotate(${imgItem.rotationDeg}deg)`,
                          filter: previewCssFilter,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {(layoutMode === 'collage_4up' || layoutMode === 'collage_6up' || layoutMode === 'collage_9up') && (
                <div
                  className={`w-full h-full grid gap-1.5 ${
                    layoutMode === 'collage_9up'
                      ? 'grid-cols-3 grid-rows-3'
                      : layoutMode === 'collage_6up'
                      ? 'grid-cols-2 grid-rows-3'
                      : 'grid-cols-2 grid-rows-2'
                  }`}
                >
                  {sheetImages.map((imgItem) => (
                    <div
                      key={imgItem.id}
                      className="w-full h-full border border-stone-100 rounded flex items-center justify-center overflow-hidden"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgItem.dataUrl}
                        alt={imgItem.name}
                        className={objFitClass}
                        style={{
                          width: `${scalePercent}%`,
                          height: `${scalePercent}%`,
                          transform: `rotate(${imgItem.rotationDeg}deg)`,
                          filter: previewCssFilter,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {(layoutMode === 'passport_grid' || layoutMode === 'stamp_grid') && sheetImages[0] && (
                <div className="w-full grid grid-cols-4 gap-1.5 pt-1 self-start">
                  {Array.from({ length: layoutMode === 'stamp_grid' ? 16 : 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[35/45] border border-stone-200 flex items-center justify-center overflow-hidden bg-stone-50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sheetImages[0].dataUrl}
                        alt="Grid photo"
                        className="object-cover"
                        style={{
                          width: `${scalePercent}%`,
                          height: `${scalePercent}%`,
                          transform: `rotate(${sheetImages[0].rotationDeg}deg)`,
                          filter: previewCssFilter,
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {totalSheets > 1 && (
              <div className="flex items-center gap-3 mt-3">
                <button
                  type="button"
                  disabled={safeSheetIdx === 0}
                  onClick={() => setPreviewSheetIdx((i) => Math.max(0, i - 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-xs font-bold disabled:opacity-40"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  disabled={safeSheetIdx >= totalSheets - 1}
                  onClick={() => setPreviewSheetIdx((i) => Math.min(totalSheets - 1, i + 1))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-xs font-bold disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isBuilding}
            onClick={onConfirmBuildPdf}
            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-black py-3.5 px-4 rounded-xl shadow-md shadow-orange-600/20 flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50 text-sm"
          >
            {isBuilding ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Building Print PDF...</span>
              </>
            ) : (
              <>
                <span>
                  Create Print PDF ({totalSheets} {totalSheets === 1 ? 'Page' : 'Pages'}) &amp; Continue
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
