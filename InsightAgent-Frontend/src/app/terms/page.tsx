'use client';

import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/lib/auth';

export default function TermsPage() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background relative overflow-hidden font-sans pb-24">
      <div className="absolute inset-0 bg-grid-pattern opacity-100 pointer-events-none" />
      <div className="absolute inset-0 ambient-glow pointer-events-none" />

      <Navbar user={user} logout={logout} />

      <main className="container mx-auto px-4 py-10 sm:py-16 relative z-10 max-w-3xl">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-zinc-100 mb-6 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>

        <div className="rounded-2xl border border-white/5 bg-zinc-900/20 backdrop-blur-md p-6 sm:p-10 space-y-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-100 tracking-tight">
                Terms of Service
              </h1>
              <p className="text-xs text-zinc-500 font-semibold mt-0.5">
                Last updated: December 2026
              </p>
            </div>
          </div>

          <div className="space-y-5 text-sm text-zinc-300 leading-relaxed">
            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">1. Credits &amp; Usage</h2>
              <p className="text-xs text-zinc-400">
                New accounts receive 5 free query credits. Additional credits are sold as one-time non-expiring packs. Each new uncached AI query consumes 1 credit; cache hits and permanently failed queries cost 0 credits (automatically refunded).
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">2. Acceptable Use</h2>
              <p className="text-xs text-zinc-400">
                You agree to upload only datasets you are authorized to process and not to attempt unauthorized access, rate-limit evasion, or SQL injection against the platform.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">3. Accuracy of AI Outputs</h2>
              <p className="text-xs text-zinc-400">
                Generated SQL queries, charts, and recommendations are provided to accelerate analysis. Every result displays the exact executed SQL so you should review and verify critical business figures before making financial or legal decisions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">4. Contact</h2>
              <p className="text-xs text-zinc-400">
                Questions about these terms or credit purchases can be sent to{' '}
                <a
                  href="mailto:hazem.soliman.dev@gmail.com"
                  className="text-indigo-400 hover:text-indigo-300 underline"
                >
                  hazem.soliman.dev@gmail.com
                </a>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
