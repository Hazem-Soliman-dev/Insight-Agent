'use client';

import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/lib/auth';

export default function PrivacyPage() {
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
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-100 tracking-tight">
                Privacy Policy
              </h1>
              <p className="text-xs text-zinc-500 font-semibold mt-0.5">
                Last updated: December 2026
              </p>
            </div>
          </div>

          <div className="space-y-5 text-sm text-zinc-300 leading-relaxed">
            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">1. Data We Store</h2>
              <p className="text-xs text-zinc-400">
                InsightAgent stores your authentication profile (via Clerk), projects, uploaded CSV datasets in isolated PostgreSQL tables scoped to your project, saved conversation messages, and credit transaction records.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">2. How AI Queries Work</h2>
              <p className="text-xs text-zinc-400">
                When you ask a question, your table schema names, column names, up to two sample rows, and question are sent to Groq LLM to generate a read-only PostgreSQL SELECT query. Queries execute inside a read-only transaction restricted to your own project&apos;s uploaded tables.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">3. Payments &amp; Billing</h2>
              <p className="text-xs text-zinc-400">
                Credit purchases are processed by Polar. InsightAgent does not store raw payment card details — only verified order identifiers and credit balance ledger entries.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-zinc-100">4. Deletion &amp; Control</h2>
              <p className="text-xs text-zinc-400">
                You may delete individual CSV datasets, clear project chat history, or delete entire projects at any time from your workspace. Deleting a dataset or project immediately drops its PostgreSQL table.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
