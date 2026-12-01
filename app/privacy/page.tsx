import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Shield } from 'lucide-react';

export const metadata = {
  title: 'Privacy Policy | Auto Prints',
  description: 'Zero-retention privacy policy and data protection terms for Auto Prints kiosk services.',
};

export default function PrivacyPolicyPage() {
  const lastUpdated = 'November 16, 2026';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-orange-600 selection:text-white">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-40 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <span className="text-xs font-mono text-slate-400">Effective Date: {lastUpdated}</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-12 flex-1 flex flex-col gap-8">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 text-slate-300 text-xs font-mono mb-4 border border-slate-700">
            <Shield className="w-3.5 h-3.5 text-orange-500" />
            <span>Zero-Retention Architecture</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">Privacy Policy</h1>
          <p className="text-sm text-slate-400 mt-2">
            Auto Prints (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) provides a self-service document printing infrastructure for physical retail copy shops. This policy describes how documents and transaction data are handled under the Information Technology Act, 2000 and the Digital Personal Data Protection Act (DPDPA).
          </p>
        </div>

        {/* Section 1 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">1.</span> Principle of Zero Retention
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Auto Prints does not maintain permanent archives, databases, or cloud backups of customer documents. When you upload a PDF, image, or document through our kiosk interface:
          </p>
          <ul className="text-xs text-slate-300 space-y-2 list-disc list-inside">
            <li>The file is temporarily held in an encrypted ephemeral buffer on the host server solely for the purpose of page counting, rendering, and rasterization.</li>
            <li>The buffer payload is transmitted over an encrypted TLS 1.3 socket directly to the shopkeeper&apos;s local desktop printer agent.</li>
            <li>Immediately upon confirmation from the hardware printer spooler that the document has been printed, the server executes a permanent filesystem unlink (purge) of the file.</li>
            <li>Any unprinted or abandoned uploads are automatically expunged by our automated background garbage collector within 30 minutes of upload.</li>
          </ul>
        </section>

        {/* Section 2 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">2.</span> Information We Collect
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            We practice strict data minimization. The only data items processed include:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
            <div className="bg-slate-950 border border-slate-800/80 rounded p-3">
              <span className="font-semibold text-white block mb-1">Print Job Metadata</span>
              <span>File name, file size (bytes), detected page count, selected print options (color mode, duplex, copies, paper size), and assigned ticket number.</span>
            </div>
            <div className="bg-slate-950 border border-slate-800/80 rounded p-3">
              <span className="font-semibold text-white block mb-1">Transaction Identifiers</span>
              <span>Payment status, merchant reference ID, timestamp, and amount billed. We do not store banking credentials, UPI PINs, or card numbers.</span>
            </div>
          </div>
        </section>

        {/* Section 3 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">3.</span> Payment Processing Security
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            All electronic payments initiated via UPI, QR code, or cards are processed directly through authorized, PCI-DSS compliant payment aggregators and the National Payments Corporation of India (NPCI) network. Customer financial data is never exposed to or stored on Auto Prints infrastructure.
          </p>
        </section>

        {/* Section 4 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">4.</span> Document Content Responsibility
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            We do not index, inspect, parse, or train machine learning models on the text or graphics contained within user documents. Customers remain solely responsible for ensuring they possess the necessary legal rights to reproduce submitted materials.
          </p>
        </section>

        {/* Section 5 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">5.</span> Grievance Officer & Contact
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Under the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, queries or concerns regarding data processing may be directed to our designated grievance officer:
          </p>
          <div className="bg-slate-950 border border-slate-800 rounded p-3 text-xs text-slate-400 font-mono">
            <p className="text-white font-semibold">Grievance Officer: Compliance Operations</p>
            <p>Email: legal@autoprints.in</p>
            <p>Domain: autoprints.in</p>
            <p>Jurisdiction: New Delhi, India</p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-6 px-6 text-center text-xs text-slate-500 bg-slate-900/50">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>&copy; 2026 Auto Prints. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-slate-300 transition">Terms of Service</Link>
            <Link href="/privacy" className="text-orange-500 font-medium">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
