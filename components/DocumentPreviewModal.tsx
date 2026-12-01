'use client';

import React, { useState } from 'react';
import { FileText, X, ChevronLeft, ChevronRight, Eye, CheckCircle2 } from 'lucide-react';

interface DocumentPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  fileUrl: string;
  pageCount: number;
}

export function DocumentPreviewModal({
  isOpen,
  onClose,
  fileName,
  fileUrl,
  pageCount,
}: DocumentPreviewModalProps) {
  const [currentPage, setCurrentPage] = useState(1);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white border border-stone-200 w-full max-w-lg sm:max-w-xl md:max-w-2xl rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] text-stone-900">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center flex-shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div className="truncate">
              <h3 className="font-bold text-sm text-stone-900 truncate max-w-[260px]">{fileName}</h3>
              <p className="text-[11px] text-stone-500">
                {pageCount} total pages • Ready for high-speed laser spool
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-stone-100 text-stone-400 hover:text-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Page Canvas Simulator */}
        <div className="p-6 flex-1 flex flex-col items-center justify-center overflow-y-auto bg-[#FAF8F5]">
          {/* Virtual Sheet Simulator */}
          <div className="w-64 h-84 sm:w-72 sm:h-96 bg-white rounded-xl shadow-xl border border-stone-300 p-5 flex flex-col justify-between text-stone-800 relative select-none">
            {/* Page Header */}
            <div className="flex items-center justify-between border-b border-stone-200 pb-2 text-[10px] text-stone-400 font-bold uppercase tracking-wider">
              <span>Auto Prints Preview</span>
              <span className="text-orange-600 font-bold">Page {currentPage} of {pageCount}</span>
            </div>

            {/* Document Content Skeleton & Highlights */}
            <div className="flex-1 flex flex-col gap-2.5 py-4">
              <div className="h-4 bg-stone-900 rounded w-3/4"></div>
              <div className="h-2.5 bg-stone-200 rounded w-full"></div>
              <div className="h-2.5 bg-stone-200 rounded w-5/6"></div>
              <div className="h-2.5 bg-stone-200 rounded w-4/6"></div>

              {/* Graphic / Page Layout Simulation */}
              <div className="flex-1 rounded-xl border border-stone-200 bg-[#FAF8F5] text-stone-600 flex flex-col items-center justify-center p-3 text-center my-2 transition">
                <FileText className="w-8 h-8 mb-1.5 text-orange-600" />
                <span className="text-xs font-bold text-stone-800">
                  Crisp 600 DPI Document Layout
                </span>
                <span className="text-[10px] text-stone-500 mt-0.5">
                  Pre-flight checked for optimal margins & sharp text
                </span>
              </div>

              <div className="h-2.5 bg-stone-200 rounded w-full"></div>
              <div className="h-2.5 bg-stone-200 rounded w-2/3"></div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-stone-200 text-[9px] text-stone-400">
              <span className="flex items-center gap-1 text-emerald-700 font-bold">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Margins Safe for Stapling
              </span>
              <span>A4 Standard</span>
            </div>
          </div>

          {/* Stepper controls */}
          <div className="flex items-center gap-4 mt-5">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 disabled:opacity-40 text-stone-800 transition flex items-center gap-1 text-xs font-bold shadow-xs"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Prev</span>
            </button>

            <span className="text-xs font-bold text-stone-700">
              Page <span className="text-orange-600">{currentPage}</span> of {pageCount}
            </span>

            <button
              disabled={currentPage >= pageCount}
              onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 disabled:opacity-40 text-stone-800 transition flex items-center gap-1 text-xs font-bold shadow-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-stone-200 flex items-center justify-between bg-white text-xs text-stone-500">
          <div className="flex items-center gap-2">
            <span>Zero-Retention: file purged after print collection</span>
            {fileUrl && (
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-600 hover:text-orange-700 font-semibold underline text-[11px] hidden sm:inline"
              >
                Open Original ↗
              </a>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold transition shadow-md shadow-orange-600/25"
          >
            Done Previewing
          </button>
        </div>
      </div>
    </div>
  );
}
