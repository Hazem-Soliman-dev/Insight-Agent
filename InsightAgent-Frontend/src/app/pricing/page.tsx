'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Check, Loader2, Coins, Sparkles, Mail, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Navbar } from '@/components/Navbar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth';
import { subscriptionApi, type CreditPlan } from '@/lib/api';
import { toast } from 'sonner';

const SALES_EMAIL = 'hazem.soliman.dev@gmail.com';

function PricingContent() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const searchParams = useSearchParams();
  const rawReturnTo = searchParams.get('returnTo');
  const returnTo =
    rawReturnTo && rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//')
      ? rawReturnTo
      : undefined;

  const [plans, setPlans] = useState<CreditPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);

  useEffect(() => {
    loadPlans();
  }, []);

  const loadPlans = async () => {
    try {
      const data = await subscriptionApi.getPlans();
      setPlans(data);
    } catch (error) {
      console.error('Failed to load plans:', error);
      toast.error('Failed to load credit plans');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckout = async (planId: string) => {
    if (!user) {
      toast.info('Create a free account first (includes 5 free credits).');
      router.push('/register');
      return;
    }

    setCheckoutLoading(planId);
    try {
      const data = await subscriptionApi.createCheckout(planId, returnTo);
      if (data.url) {
        toast.loading('Redirecting to Polar secure checkout...');
        window.location.href = data.url;
      } else {
        toast.error('Failed to initiate checkout session');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error('Failed to initiate checkout. Please try again.');
    } finally {
      setCheckoutLoading(null);
    }
  };

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(SALES_EMAIL);
    setEmailCopied(true);
    toast.success('Email copied to clipboard');
    setTimeout(() => setEmailCopied(false), 2000);
  };

  const starterUnitPrice = (() => {
    const starter = plans.find((p) => p.id === 'credits-starter');
    return starter && starter.credits > 0 ? starter.price / starter.credits : 0.25;
  })();

  const getPlanFeatures = (credits: number) => [
    `${credits.toLocaleString()} non-expiring query credits`,
    'Multi-CSV AI JOINs & follow-up context',
    'Bar, Line, Area & Pie chart switcher',
    'CSV data & printable PDF report exports',
    '0 credits charged on cache hits or failed queries',
  ];

  return (
    <div className="min-h-screen bg-background relative overflow-hidden font-sans pb-0">
      {/* Glowing Background Grids & Ambient Blobs */}
      <div className="absolute inset-0 bg-grid-pattern opacity-100 pointer-events-none" />
      <div className="absolute inset-0 ambient-glow pointer-events-none" />
      <div className="absolute top-[10%] left-[-10%] w-[30rem] h-[30rem] rounded-full bg-violet-600/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[10%] right-[-10%] w-[35rem] h-[35rem] rounded-full bg-cyan-600/5 blur-[140px] pointer-events-none" />

      <Navbar user={user} logout={logout} />

      <main className="container mx-auto px-4 py-8 sm:py-16 relative z-10 max-w-6xl">
        <div className="text-center mb-10 sm:mb-16 space-y-4">
          <h2 className="text-3xl sm:text-5xl font-[950] tracking-tight text-zinc-100 leading-[1.1] text-balance">
            Transparent
            <span className="block mt-1 text-[20px] sm:inline sm:mt-0 bg-gradient-to-r from-primary via-fuchsia-400 to-cyan-400 bg-clip-text text-transparent select-none pb-1 sm:pb-2">
              {' '}
              Pay-As-You-Go Credits
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-xl mx-auto leading-relaxed text-balance">
            Purchase credit packs to execute agentic data analysis. Zero monthly subscriptions or recurring fees.
          </p>
          {user ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/5 text-xs text-indigo-300 font-bold shadow-sm shadow-indigo-500/5 select-none mt-2">
              <Coins className="h-3.5 w-3.5 text-indigo-400 animate-pulse" />
              <span>Current Balance: </span>
              <span className="font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">
                {user.creditsBalance} credits
              </span>
            </div>
          ) : (
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs text-emerald-300 font-bold transition-colors mt-2"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>Start with 5 Free Credits — No Card Required</span>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
          </div>
        ) : (
          <div className="flex md:grid md:grid-cols-3 gap-4 sm:gap-6 overflow-x-auto md:overflow-x-visible pb-4 md:pb-0 snap-x snap-mandatory md:mx-0 md:px-0 scrollbar-none max-w-6xl mx-auto">
            {plans.map((plan) => {
              const isPopular = plan.id === 'credits-growth';
              const isBestValue = plan.id === 'credits-power';
              const unitPrice = plan.credits > 0 ? plan.price / plan.credits : 0;
              const savingsPct =
                starterUnitPrice > 0 && unitPrice < starterUnitPrice
                  ? Math.round(((starterUnitPrice - unitPrice) / starterUnitPrice) * 100)
                  : 0;
              const features = getPlanFeatures(plan.credits);

              return (
                <Card
                  key={plan.id}
                  className={`relative backdrop-blur-md transition-all duration-300 rounded-2xl overflow-hidden min-w-[260px] sm:min-w-[320px] md:min-w-0 flex-1 shrink-0 md:shrink snap-center flex flex-col justify-between ${
                    isPopular
                      ? 'border-indigo-500/70 shadow-[0_0_30px_rgba(99,102,241,0.12)] scale-100 md:scale-105 bg-zinc-950/85 z-10'
                      : 'border-white/5 bg-zinc-900/10 hover:border-zinc-800/80 hover:bg-zinc-900/30'
                  }`}
                >
                  {(isPopular || isBestValue) && (
                    <div className="absolute top-3 right-3">
                      <Badge
                        className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 border ${
                          isPopular
                            ? 'bg-indigo-600/90 text-white border-indigo-400/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {isPopular ? 'Most Popular' : 'Best Value'}
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="text-center p-5 pb-3 pt-9">
                    <CardTitle className="text-xl font-extrabold text-zinc-100 tracking-tight">
                      {plan.name}
                    </CardTitle>
                    <CardDescription className="text-xs text-zinc-500 font-semibold">
                      {plan.description}
                    </CardDescription>
                    <div className="mt-4 flex items-baseline justify-center gap-1">
                      <span className="text-4xl sm:text-5xl font-black tracking-tight text-zinc-100">
                        ${plan.price}
                      </span>
                      <span className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
                        one-time
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-2 text-[11px] font-bold">
                      <span className="text-zinc-400">
                        ${unitPrice.toFixed(2)} / query
                      </span>
                      {savingsPct > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[10px] font-extrabold">
                          Save {savingsPct}%
                        </span>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 pt-3 flex-1 flex flex-col justify-between">
                    <ul className="space-y-2.5 mb-6">
                      {features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5 text-zinc-300 font-medium">
                          <Check className="h-4.5 w-4.5 text-indigo-400 flex-shrink-0 mt-0.5" />
                          <span className="text-xs leading-relaxed">{feature}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      className={`w-full py-5.5 rounded-xl text-xs font-extrabold shadow-md cursor-pointer transition-all duration-200 border ${
                        isPopular
                          ? 'bg-indigo-600 hover:bg-indigo-500 text-white hover:-translate-y-0.5 border-indigo-500/30 shadow-indigo-600/20'
                          : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-800 hover:-translate-y-0.5'
                      }`}
                      onClick={() => handleCheckout(plan.id)}
                      disabled={checkoutLoading !== null}
                    >
                      {checkoutLoading === plan.id ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                      ) : (
                        `Buy ${plan.credits.toLocaleString()} Credits`
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <div className="mt-12 text-center max-w-xl mx-auto bg-zinc-900/10 backdrop-blur-md border border-white/5 p-6 rounded-2xl shadow-xl mb-14 sm:mb-0">
          <h3 className="font-black text-zinc-200 mb-1.5 tracking-tight uppercase text-xs">
            Need bulk credits?
          </h3>
          <p className="text-xs text-zinc-400 mb-5 leading-relaxed font-semibold">
            We provide tailored credit bundles for teams, higher dataset limits, and dedicated deployments.
          </p>
          <Button
            onClick={() => setContactOpen(true)}
            className="bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 border border-zinc-800 rounded-xl text-xs font-extrabold py-5 px-6 shadow-sm transition-all duration-200 cursor-pointer"
          >
            Contact Enterprise Sales
          </Button>
        </div>
      </main>

      {/* Enterprise Contact Dialog */}
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent className="border-white/5 bg-zinc-950/95 backdrop-blur-md max-w-md rounded-2xl shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-zinc-100 font-extrabold text-lg">
              Custom Credit Bundles
            </DialogTitle>
            <DialogDescription className="text-zinc-400 text-xs font-semibold leading-relaxed">
              Reach out with your expected monthly query volume and dataset size, and we&apos;ll set up a tailored package.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/40 my-2">
            <span className="text-xs font-mono text-zinc-200 truncate">{SALES_EMAIL}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopyEmail}
              className="h-8 px-2.5 text-xs font-bold text-zinc-300 hover:text-white rounded-lg gap-1.5 shrink-0 cursor-pointer"
            >
              {emailCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {emailCopied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <DialogFooter className="gap-2.5">
            <Button
              variant="outline"
              onClick={() => setContactOpen(false)}
              className="rounded-xl text-xs font-bold border-zinc-800 bg-zinc-900/30 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-900/60"
            >
              Close
            </Button>
            <Button
              asChild
              className="rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/25 gap-1.5"
            >
              <a href={`mailto:${SALES_EMAIL}?subject=InsightAgent%20Enterprise%20Credits`}>
                <Mail className="h-3.5 w-3.5" />
                Open Email App
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PricingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      }
    >
      <PricingContent />
    </Suspense>
  );
}
