import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Scale } from 'lucide-react';

export const metadata = {
  title: 'Terms of Service | Auto Prints',
  description: 'Terms and conditions governing the use of Auto Prints kiosk software and merchant services.',
};

export default function TermsOfServicePage() {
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
            <Scale className="w-3.5 h-3.5 text-orange-500" />
            <span>Commercial Agreement</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">Terms of Service</h1>
          <p className="text-sm text-slate-400 mt-2">
            These terms govern your access to and use of the Auto Prints kiosk platform, mobile web portals, and local print agent software. By uploading documents or processing payments through this platform, you agree to be bound by these terms.
          </p>
        </div>

        {/* Section 1 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">1.</span> Service Scope & Platform Role
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Auto Prints operates exclusively as a technology provider offering document transmission, page counting, and printer queuing software. The physical printing hardware, paper stocks, toner supplies, and counter pickup services are owned and operated by independent third-party merchants (the &quot;Print Shop Partner&quot;).
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            Auto Prints does not own, lease, or mechanically service the partner&apos;s printing machines. Mechanical print defects (such as toner fading, paper misalignment, or mechanical jams) remain the operational responsibility of the retail shop operator.
          </p>
        </section>

        {/* Section 2 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">2.</span> Payment Settlement & Refund Policy
          </h2>
          <ul className="text-xs text-slate-300 space-y-2 list-disc list-inside">
            <li>Payments are initiated through UPI, dynamic QR, or payment gateways authorized by the Reserve Bank of India (RBI).</li>
            <li>Once payment is verified, the document is immediately queued for hardware execution. Due to the instantaneous nature of automated spooling, cancellation is not possible once printing has commenced.</li>
            <li>In the event of hardware failure (e.g. fatal paper jam, power outage, or out-of-paper status), the customer must present their numerical pickup token to the shopkeeper at the counter. The shopkeeper can either route the job to an alternate printer or issue an immediate cash or UPI refund at the counter.</li>
          </ul>
        </section>

        {/* Section 3 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">3.</span> User Conduct & Lawful Document Reproduction
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Users agree not to upload, transmit, or attempt to print any document that:
          </p>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li>Infringes upon third-party copyrights, trademarks, or proprietary rights without authorization.</li>
            <li>Constitutes forged identification documents, counterfeit monetary instruments, or unauthorized official government seals.</li>
            <li>Contains illegal, obscene, defamatory, or prohibited materials under the Indian Penal Code or applicable laws.</li>
          </ul>
          <p className="text-xs text-slate-400 mt-2">
            The customer assumes full civil and criminal liability for the contents of submitted files.
          </p>
        </section>

        {/* Section 4 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">4.</span> Ephemeral Processing & No Document Storage Warranty
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            In accordance with our Zero-Retention Policy, files are automatically purged from host memory upon print completion. Auto Prints cannot recover, retrieve, or restore any document once printing has finished. Customers must maintain independent copies of all submitted documents.
          </p>
        </section>

        {/* Section 5 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">5.</span> Limitation of Liability
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            To the maximum extent permitted by applicable law, Auto Prints and its affiliates shall not be liable for any indirect, incidental, special, or consequential damages resulting from lost files, delayed academic submissions, hardware malfunctions, or merchant counter closures.
          </p>
        </section>

        {/* Section 6 */}
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <span className="text-orange-500">6.</span> Governing Law & Jurisdiction
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            These terms are governed by and construed in accordance with the laws of India. Any disputes arising in connection with these terms shall be subject to the exclusive jurisdiction of the competent courts in New Delhi, India.
          </p>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-6 px-6 text-center text-xs text-slate-500 bg-slate-900/50">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>&copy; 2026 Auto Prints. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="text-orange-500 font-medium">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-slate-300 transition">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
