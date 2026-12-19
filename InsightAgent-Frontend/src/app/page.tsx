'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  FolderOpen, Trash2, Loader2, Brain, Database, Sparkles,
  CheckCircle2, ChevronRight, Terminal, BarChart2, ShieldCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Navbar } from '@/components/Navbar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { projectsApi, uploadApi } from '@/lib/api';
import { createSampleDatasetFiles } from '@/lib/sample-datasets';
import { useAuth } from '@/lib/auth';
import { toast } from 'sonner';
import type { Project } from '@/types';

// ==========================================
// INTERACTIVE HIGH-FIDELITY APP PLAYGROUND
// ==========================================
function MockupDashboard() {
  const [activeTab, setActiveTab] = useState<'sales' | 'churn' | 'marketing'>('sales');

  const tabs = {
    sales: {
      fileName: 'sales_data_q1.csv',
      rows: '1,420 rows',
      query: 'Identify the top performing product category and show quarterly revenue trends.',
      response: 'Based on the provided dataset, the top-performing category is Enterprise Software, generating $482,500 (42.8% of total revenue). Here is the visual breakdown and analysis:',
      recommendations: [
        'Increase marketing spend on Enterprise Software by 15% to leverage the 8.4% MoM growth rate.',
        'Optimize discount schedules for Retail SaaS which showed a high transaction volume but lower average deal size ($120 vs $450).'
      ],
      chartTitle: 'Quarterly Revenue by Category (USD)',
      chartData: [
        { label: 'Ent. Software', val: 80, color: 'from-violet-500 to-indigo-500' },
        { label: 'Retail SaaS', val: 45, color: 'from-fuchsia-500 to-pink-500' },
        { label: 'Consulting', val: 30, color: 'from-cyan-500 to-blue-500' },
        { label: 'On-Premise', val: 15, color: 'from-emerald-500 to-teal-500' }
      ]
    },
    churn: {
      fileName: 'customer_churn.csv',
      rows: '850 rows',
      query: 'Analyse customer churn patterns. Who is most likely to cancel their subscription?',
      response: 'Our cohort analysis shows that customers on monthly plans with less than 3 active user seats are 4.2x more likely to churn than annual accounts. Visual cohort breakdown below:',
      recommendations: [
        'Launch an in-app prompt offering 2 months free to monthly plans transitioning to annual billing.',
        'Trigger a customer success review workflow for accounts with seat utilization dropping below 40%.'
      ],
      chartTitle: 'Churn Rate (%) by Cohort & Account Type',
      chartData: [
        { label: 'Monthly (1-3 seats)', val: 92, color: 'from-pink-600 to-red-500' },
        { label: 'Monthly (4+ seats)', val: 48, color: 'from-amber-500 to-orange-500' },
        { label: 'Annual (1-3 seats)', val: 22, color: 'from-violet-500 to-purple-500' },
        { label: 'Annual (4+ seats)', val: 8, color: 'from-emerald-500 to-teal-500' }
      ]
    },
    marketing: {
      fileName: 'marketing_roi.csv',
      rows: '340 rows',
      query: 'Compare acquisition costs (CAC) against Customer Lifetime Value (LTV) across all ad channels.',
      response: 'The data indicates Paid Search remains our most cost-efficient scale channel with an LTV:CAC ratio of 5.8x, followed by Organic Search. Social Ads have high CAC ($240) and low relative LTV.',
      recommendations: [
        'Reallocate 20% of underperforming Social Ads budget directly into high-ROI Paid Search keywords.',
        'Refine the retargeting audience parameters on social platforms to decrease initial acquisition cost.'
      ],
      chartTitle: 'LTV:CAC Ratio by Marketing Channel',
      chartData: [
        { label: 'Paid Search (5.8x)', val: 96, color: 'from-emerald-500 to-teal-500' },
        { label: 'Organic (4.2x)', val: 70, color: 'from-cyan-500 to-blue-500' },
        { label: 'Referrals (3.5x)', val: 58, color: 'from-violet-500 to-indigo-500' },
        { label: 'Social Ads (1.8x)', val: 30, color: 'from-pink-500 to-red-500' }
      ]
    }
  };

  const current = tabs[activeTab];

  return (
    <div className="w-full max-w-5xl mx-auto rounded-2xl border-0 md:border border-zinc-800 bg-transparent md:bg-zinc-950/70 shadow-none md:shadow-2xl backdrop-blur-none md:backdrop-blur-lg overflow-hidden text-left flex flex-col md:flex-row h-auto md:h-[620px]">

      {/* Sidebar: Dataset Browser */}
      <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-zinc-800/50 bg-transparent md:bg-zinc-950/40 p-0 pb-4 md:p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Active Datasets</span>
          <span className="flex items-center justify-center h-5 w-5 rounded bg-primary/20 text-[10px] font-bold text-primary">3</span>
        </div>

        {/* Dataset Buttons */}
        <div className="flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-x-visible pb-2 md:pb-0 scrollbar-none">
          {(Object.keys(tabs) as Array<'sales' | 'churn' | 'marketing'>).map((key) => {
            const data = tabs[key];
            const isSelected = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex-1 shrink-0 md:w-full flex items-center justify-between p-3 rounded-xl border transition-all duration-300 min-w-[160px] md:min-w-0 ${isSelected
                  ? 'bg-indigo-500/10 border-indigo-500/35 text-indigo-300 shadow-[0_0_20px_rgba(99,102,241,0.06)] md:translate-x-1'
                  : 'bg-zinc-900/20 border-white/5 text-zinc-400 hover:bg-zinc-900/55 hover:text-zinc-200 hover:border-zinc-800'
                  }`}
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <Database className={`h-4 w-4 shrink-0 ${isSelected ? 'text-indigo-400' : 'text-zinc-500'}`} />
                  <div className="truncate">
                    <p className={`text-xs font-extrabold ${isSelected ? 'text-zinc-100' : 'text-zinc-300'}`}>{data.fileName}</p>
                    <p className="text-[10px] text-zinc-500 font-semibold">{data.rows}</p>
                  </div>
                </div>
                <ChevronRight className={`h-3 w-3 shrink-0 transition-transform ${isSelected ? 'text-indigo-400 translate-x-0.5' : 'text-zinc-600'} hidden md:block`} />
              </button>
            );
          })}
        </div>

        {/* Sidebar Info Section */}
        <div className="mt-auto hidden md:flex flex-col gap-3.5 p-3.5 rounded-xl border border-white/5 bg-zinc-900/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="text-[11px] font-bold text-zinc-300">Read-Only SQL Sandbox</span>
          </div>
          <p className="text-[10px] text-zinc-500 leading-relaxed font-medium">
            Project-scoped table allowlists, Clerk JWT auth, and read-only PostgreSQL transactions with timeouts.
          </p>
        </div>
      </div>

      {/* Main Panel: Interactive Chat & Dashboard Output */}
      <div className="flex-1 flex flex-col bg-zinc-950/10 overflow-hidden">

        {/* Playground Top Info Bar */}
        <div className="border-b border-white/5 py-3 md:py-4 px-0 md:px-6 flex flex-row items-center justify-between gap-3 bg-transparent md:bg-zinc-950/20">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse-glow" />
            <span className="text-xs font-bold text-zinc-300">Autonomous BI Agent: Active</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-zinc-400 font-bold px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800">
            <Terminal className="h-3 w-3 text-indigo-400" />
            <span>Schema: auto-profiled</span>
          </div>
        </div>

        {/* Play Space Body */}
        <div className="flex-1 px-0 py-4 md:p-6 overflow-y-auto flex flex-col gap-6 scrollbar-thin">

          {/* User Request Bubble */}
          <div className="flex items-start gap-2.5 max-w-[95%] md:max-w-[85%] self-end">
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white p-3.5 md:p-4 rounded-2xl rounded-tr-sm shadow-lg shadow-indigo-600/10 transition-all duration-200">
              <p className="text-xs font-bold leading-relaxed">{current.query}</p>
            </div>
            <div className="h-8.5 w-8.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center text-xs font-extrabold text-indigo-400 shrink-0 select-none shadow-md">
              U
            </div>
          </div>

          {/* AI Response Bubble */}
          <div className="flex items-start gap-2.5 max-w-[98%] md:max-w-[90%]">
            <div className="h-8.5 w-8.5 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-indigo-500/20 select-none">
              <Brain className="h-4.5 w-4.5" />
            </div>
            <div className="flex-1 space-y-4">
              <div className="bg-zinc-900/40 backdrop-blur-md border border-white/5 p-4 rounded-2xl rounded-tl-sm shadow-xl shadow-black/20">
                <p className="text-xs text-zinc-300 leading-relaxed font-medium">{current.response}</p>
              </div>

              {/* Graphical Insights Card */}
              <div className="border border-white/5 bg-zinc-900/20 backdrop-blur-md rounded-2xl p-5 space-y-4 shadow-xl shadow-black/10">
                <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
                  <div className="flex items-center gap-2">
                    <BarChart2 className="h-4 w-4 text-indigo-400" />
                    <h4 className="text-xs font-bold text-zinc-200 tracking-wide">{current.chartTitle}</h4>
                  </div>
                  <span className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-wider">Auto-generated</span>
                </div>

                {/* Horizontal Bar Chart */}
                <div className="space-y-3.5">
                  {current.chartData.map((bar, idx) => (
                    <div key={idx} className="space-y-1.5 group">
                      <div className="flex justify-between text-[11px] font-semibold text-zinc-400">
                        <span className="group-hover:text-zinc-200 transition-colors font-bold">{bar.label}</span>
                        <span className="text-zinc-500 group-hover:text-zinc-300 font-bold">{bar.val}%</span>
                      </div>
                      <div className="h-2.5 w-full bg-zinc-950/80 rounded-full overflow-hidden border border-zinc-900/40">
                        <div
                          className={`h-full bg-gradient-to-r ${bar.color} rounded-full transition-all duration-700 ease-out shadow-[0_0_10px_rgba(99,102,241,0.2)]`}
                          style={{ width: `${bar.val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Actionable Suggestions */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-zinc-400 uppercase tracking-wider pl-1">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Actionable Recommendations</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {current.recommendations.map((rec, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-3 rounded-xl border border-white/5 bg-zinc-900/10 md:bg-zinc-900/20 hover:bg-zinc-900/50 hover:border-zinc-800 transition-all duration-200">
                      <CheckCircle2 className="h-4.5 w-4.5 text-indigo-500 shrink-0 mt-0.5" />
                      <p className="text-[11px] text-zinc-300 leading-relaxed font-semibold">{rec}</p>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>

        </div>

      </div>
    </div>
  );
}

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading, logout, refreshUser } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isCreatingDemo, setIsCreatingDemo] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    if (user) {
      loadProjects();
    } else {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && searchParams.get('payment') === 'success') {
      toast.success('Credits purchased successfully!');
      refreshUser();
      router.replace('/');
    }
  }, [user, searchParams, refreshUser, router]);

  const loadProjects = async () => {
    try {
      const data = await projectsApi.getAll();
      setProjects(data);
    } catch {
      toast.error('Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return;

    setIsCreating(true);
    try {
      const project = await projectsApi.create(newProjectName.trim());
      setProjects((prev) => [project, ...prev]);
      setNewProjectName('');
      setDialogOpen(false);
      toast.success('Project created successfully');
      router.push(`/projects/${project.id}`);
    } catch {
      toast.error('Failed to create project');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateDemoProject = async () => {
    setIsCreatingDemo(true);
    try {
      const project = await projectsApi.create('E-Commerce Demo');
      const files = createSampleDatasetFiles();
      for (const file of files) {
        await uploadApi.uploadFile(project.id, file);
      }
      toast.success('Demo project created with sample datasets!');
      router.push(`/projects/${project.id}`);
    } catch {
      toast.error('Failed to create demo project');
    } finally {
      setIsCreatingDemo(false);
    }
  };

  const handleDeleteProjectClick = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setProjectToDelete(id);
  };

  const handleConfirmDeleteProject = async () => {
    if (!projectToDelete) return;
    setIsDeletingProject(true);
    try {
      await projectsApi.delete(projectToDelete);
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete));
      setProjectToDelete(null);
      toast.success('Project deleted');
    } catch {
      toast.error('Failed to delete project');
    } finally {
      setIsDeletingProject(false);
    }
  };

  // Show loading state
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Show hero page for unauthenticated users
  if (!user) {
    return (
      <div className="min-h-screen bg-background relative overflow-hidden font-sans pb-0">
        {/* Glowing Background Grids & Ambient Blobs */}
        <div className="absolute inset-0 bg-grid-pattern opacity-100 pointer-events-none" />
        <div className="absolute inset-0 ambient-glow pointer-events-none" />
        <div className="absolute top-[20%] left-[-10%] w-[30rem] h-[30rem] rounded-full bg-violet-600/5 blur-[120px] pointer-events-none animate-float-blob-1" />
        <div className="absolute bottom-[20%] right-[-10%] w-[35rem] h-[35rem] rounded-full bg-cyan-600/5 blur-[140px] pointer-events-none animate-float-blob-2" />

        {/* Unified Premium Navbar */}
        <Navbar user={user} logout={logout} />

        {/* Hero Section */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-10 md:pb-16 text-center relative z-10">
          <div className="absolute top-[5%] left-1/2 -translate-x-1/2 w-[280px] h-[280px] bg-indigo-500/10 blur-[80px] rounded-full -z-10 pointer-events-none block md:hidden animate-pulse-glow" />

          <div className="max-w-5xl mx-auto flex flex-col items-center">

            {/* Glowing Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/5 text-[10px] font-extrabold uppercase tracking-widest text-indigo-400 mb-5 sm:mb-6 animate-in fade-in slide-in-from-top-4 duration-1000 select-none shadow-[0_0_15px_rgba(99,102,241,0.05)]">
              <Sparkles className="h-3 w-3 text-indigo-400 animate-pulse" />
              <span>Agentic Business Intelligence</span>
            </div>

            <h2 className="text-4xl sm:text-6xl font-[950] tracking-tight text-zinc-100 leading-[1.15] sm:leading-[1.1] max-w-4xl text-balance">
              Transform Your Raw Data Into
              <span className="block mt-2 text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-fuchsia-400 to-cyan-400 select-none pb-1 sm:pb-2">
                Actionable Intelligence
              </span>
            </h2>

            <p className="text-sm sm:text-base text-zinc-400 max-w-2xl leading-relaxed pt-3 sm:pt-4 px-4 sm:px-0 text-balance font-medium">
              Upload complex CSV datasets and converse with agentic workflows in natural language. Our autonomous AI profiles your schemas, queries data instantly, and renders high-end visualizations.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-5 sm:pt-10 w-full max-w-md mx-auto">
              <Button size="lg" className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold px-8 py-6 rounded-xl text-sm shadow-xl shadow-indigo-600/20 hover:shadow-indigo-600/35 hover:-translate-y-0.5 transition-all duration-300 group flex items-center justify-center gap-2 border border-indigo-500/30" asChild>
                <Link href="/register">
                  Get Started Free
                  <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="w-full sm:w-auto border-zinc-800 bg-zinc-950/20 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-900/50 hover:border-zinc-700 font-bold px-8 py-6 rounded-xl text-sm transition-all duration-300 flex items-center justify-center gap-2 hover:-translate-y-0.5" asChild>
                <a href="#playground">
                  Live Playground
                </a>
              </Button>
            </div>

            <p className="text-[11px] font-semibold text-zinc-500 mt-4 tracking-wide">
              5 Free Credits Included · No Credit Card Required · 1-Click Sample Dataset
            </p>
          </div>
        </section>

        {/* Interactive App Mockup Section */}
        <section id="playground" className="container mx-auto px-4 sm:px-6 lg:px-8 pb-10 md:pb-24 relative z-10 scroll-mt-20">
          <div className="relative rounded-2xl md:p-1 md:bg-gradient-to-b md:from-zinc-800/60 md:via-zinc-800/10 md:to-transparent">
            <div className="absolute inset-0 bg-primary/5 blur-[80px] rounded-2xl pointer-events-none hidden md:block" />
            <MockupDashboard />
          </div>
        </section>

        {/* Bento Grid Features Section */}
        <section id="features" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-20 border-t border-zinc-900 relative z-10 scroll-mt-20">
          <div className="text-center max-w-3xl mx-auto mb-8 md:mb-16 space-y-4">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-100 tracking-tight">
              Supercharged with Autonomous Capabilities
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 max-w-xl mx-auto leading-relaxed">
              Ditch fragile database queries and manual graph drawing. InsightAgent takes care of the analytical lifecycle end-to-end.
            </p>
          </div>

          <div className="flex md:grid flex-row md:grid-cols-3 gap-4 md:gap-8 max-w-6xl mx-auto overflow-x-auto md:overflow-x-visible pb-4 md:pb-0 scrollbar-none px-4 md:px-0 -mx-4 md:mx-auto">
            {/* Feature 1 */}
            <div className="w-[290px] md:w-auto shrink-0 flex flex-col gap-5 rounded-2xl glass-panel glass-panel-hover p-6 sm:p-8 relative overflow-hidden text-left group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
              <div className="h-12 w-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition-transform duration-300 shadow-[0_0_15px_rgba(99,102,241,0.1)]">
                <Database className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="font-extrabold text-lg text-zinc-100 tracking-tight group-hover:text-indigo-400 transition-colors">
                  Ingest & Self-Profile
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed font-semibold">
                  Upload CSV files or link dynamic tables. Our backend profiles your fields, automatically standardizing dates, floats, and categories.
                </p>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="w-[290px] md:w-auto shrink-0 flex flex-col gap-5 rounded-2xl glass-panel glass-panel-hover p-6 sm:p-8 relative overflow-hidden text-left group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
              <div className="h-12 w-12 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform duration-300 shadow-[0_0_15px_rgba(168,85,247,0.1)]">
                <Brain className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="font-extrabold text-lg text-zinc-100 tracking-tight group-hover:text-purple-400 transition-colors">
                  Ask in Plain English
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed font-semibold">
                  Query tables using natural conversations. No complex SQL commands required. Perfect for operational managers and builders.
                </p>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="w-[290px] md:w-auto shrink-0 flex flex-col gap-5 rounded-2xl glass-panel glass-panel-hover p-6 sm:p-8 relative overflow-hidden text-left group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
              <div className="h-12 w-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform duration-300 shadow-[0_0_15px_rgba(6,182,212,0.1)]">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="font-extrabold text-lg text-zinc-100 tracking-tight group-hover:text-cyan-400 transition-colors">
                  Interactive Dashboards
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed font-semibold">
                  Instantly obtain actionable recommendations accompanied by gorgeous responsive charts. Click, zoom, and export charts to presentations.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-20 border-t border-zinc-900 relative z-10 scroll-mt-20">
          <div className="text-center max-w-3xl mx-auto mb-8 md:mb-16 space-y-4">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-100 tracking-tight">
              How InsightAgent Orchestrates Analysis
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 max-w-xl mx-auto leading-relaxed">
              Three simple, frictionless steps to uncover hidden signals inside your datasets.
            </p>
          </div>

          <div className="flex md:grid flex-row md:grid-cols-3 gap-4 md:gap-12 max-w-5xl mx-auto overflow-x-auto md:overflow-x-visible pb-4 md:pb-0 scrollbar-none px-4 md:px-0 -mx-4 md:mx-auto relative">
            {/* Visual connector lines between steps */}
            <div className="absolute top-[48px] left-8 right-8 md:left-[10%] md:right-[10%] h-0.5 bg-gradient-to-r from-primary/20 via-violet-500/20 to-cyan-500/20 z-0" />

            {/* Step 1 */}
            <div className="w-[290px] md:w-auto shrink-0 relative z-10 bg-background/80 p-6 rounded-2xl border border-zinc-900 text-center space-y-4">
              <div className="h-12 w-12 rounded-full bg-primary text-primary-foreground font-black text-sm flex items-center justify-center mx-auto shadow-lg shadow-primary/20">
                1
              </div>
              <h3 className="font-bold text-base text-zinc-200">Connect & Ingest</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Drag and drop your spreadsheet into our dashboard. The agent immediately structures and parses individual columns.
              </p>
            </div>

            {/* Step 2 */}
            <div className="w-[290px] md:w-auto shrink-0 relative z-10 bg-background/80 p-6 rounded-2xl border border-zinc-900 text-center space-y-4">
              <div className="h-12 w-12 rounded-full bg-violet-600 text-zinc-100 font-black text-sm flex items-center justify-center mx-auto shadow-lg shadow-violet-600/20">
                2
              </div>
              <h3 className="font-bold text-base text-zinc-200">Natural Chat Dialogue</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Ask specific questions. Query anomalies, sum revenues by product type, or execute segment trends with ease.
              </p>
            </div>

            {/* Step 3 */}
            <div className="w-[290px] md:w-auto shrink-0 relative z-10 bg-background/80 p-6 rounded-2xl border border-zinc-900 text-center space-y-4">
              <div className="h-12 w-12 rounded-full bg-cyan-600 text-zinc-100 font-black text-sm flex items-center justify-center mx-auto shadow-lg shadow-cyan-600/20">
                3
              </div>
              <h3 className="font-bold text-base text-zinc-200">Export & Take Action</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                View auto-rendered graphs and bulleted recommendations. Instantly share visual briefs or sync with business systems.
              </p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="w-full border-t border-zinc-800/50 bg-zinc-950/80 backdrop-blur-xl pt-8 pb-24 md:pb-8 px-4 sm:px-8 relative overflow-hidden z-10">
          {/* Background Glow */}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-primary/5 blur-[120px] rounded-full -z-10" />

          <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex flex-col items-center md:items-start gap-2">
              <Link href="/" className="text-xl font-extrabold bg-gradient-to-r from-primary to-purple-400 bg-clip-text text-transparent tracking-tight">
                InsightAgent
              </Link>
              <p className="text-zinc-500 text-xs max-w-xs text-center md:text-start leading-relaxed">
                Autonomous agentic business intelligence that unlocks deep insights from CSV datasets.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-zinc-400">
              <Link href="/pricing" className="hover:text-zinc-100 transition-colors">
                Pricing
              </Link>
              <Link href="/login" className="hover:text-zinc-100 transition-colors">
                Sign In
              </Link>
              <Link href="/privacy" className="hover:text-zinc-100 transition-colors">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-zinc-100 transition-colors">
                Terms
              </Link>
              <a
                href="https://github.com/Hazem-Soliman-dev/Insight-Agent"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-zinc-100 transition-colors"
              >
                GitHub
              </a>
            </div>

            <div className="flex items-center gap-4 text-zinc-500 text-xs">
              <span>&copy; {new Date().getFullYear()} InsightAgent. All rights reserved.</span>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // Show projects dashboard for authenticated users
  return (
    <div className="min-h-screen bg-background relative overflow-hidden font-sans pb-24">
      {/* Glowing Background Grids & Ambient Blobs */}
      <div className="absolute inset-0 bg-grid-pattern opacity-100 pointer-events-none" />
      <div className="absolute inset-0 ambient-glow pointer-events-none" />
      <div className="absolute top-[10%] left-[-10%] w-[30rem] h-[30rem] rounded-full bg-violet-600/5 blur-[120px] pointer-events-none animate-float-blob-1" />
      <div className="absolute bottom-[10%] right-[-10%] w-[35rem] h-[35rem] rounded-full bg-cyan-600/5 blur-[140px] pointer-events-none animate-float-blob-2" />

      {/* Unified Premium Navbar */}
      <Navbar
        user={user}
        logout={logout}
        actions={
          <Button onClick={() => setDialogOpen(true)} className="gap-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white py-5 px-5 rounded-xl shadow-lg shadow-indigo-600/20 hover:-translate-y-0.5 transition-all duration-200 border border-indigo-500/25 cursor-pointer">
            New Project
          </Button>
        }
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="border-white/5 bg-zinc-950/95 backdrop-blur-md max-w-md rounded-2xl shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-zinc-100 font-extrabold text-lg">Create New Project</DialogTitle>
            <DialogDescription className="text-zinc-400 text-xs font-semibold">
              Create a new project to start analyzing your data with AI.
            </DialogDescription>
          </DialogHeader>
          <div className="py-5">
            <Input
              placeholder="Project name"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
              className="bg-zinc-900/50 border-zinc-800 focus:border-indigo-500/50 text-zinc-100 placeholder-zinc-500 rounded-xl py-3 text-xs"
            />
          </div>
          <DialogFooter className="gap-2.5">
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-xl text-xs font-bold border-zinc-800 bg-zinc-900/30 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-900/60">
              Cancel
            </Button>
            <Button onClick={handleCreateProject} disabled={isCreating || !newProjectName.trim()} className="rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/25">
              {isCreating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Projects Section */}
      <main className="container mx-auto px-4 py-8 sm:py-12 relative z-10 max-w-6xl">
        <div className="mb-6 sm:mb-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-900/60 pb-4 sm:pb-6">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-100 tracking-tight leading-none">
                Your Projects
              </h2>
              {!isLoading && projects.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-[10px] font-extrabold text-indigo-400 uppercase tracking-wider">
                  {projects.length} {projects.length === 1 ? 'Project' : 'Projects'}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed font-semibold">
              Manage and analyze your dynamic CSV datasets with autonomous agentic intelligence.
            </p>
          </div>

          {!isLoading && projects.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
              <Button
                variant="outline"
                onClick={handleCreateDemoProject}
                disabled={isCreatingDemo}
                className="w-full sm:w-auto gap-2 text-xs font-bold border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 py-5 px-4 rounded-xl transition-all duration-200 cursor-pointer"
              >
                {isCreatingDemo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Try Sample Project
              </Button>
              <Button
                onClick={() => setDialogOpen(true)}
                className="w-full sm:w-auto gap-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white py-5 px-5 rounded-xl shadow-lg shadow-indigo-600/20 hover:-translate-y-0.5 transition-all duration-200 border border-indigo-500/25 cursor-pointer"
              >
                Create New Project
              </Button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : projects.length === 0 ? (
          <Card className="border border-dashed border-zinc-800 bg-zinc-950/20 backdrop-blur-md rounded-2xl shadow-xl max-w-md mx-auto overflow-hidden relative group glass-panel">
            <div className="absolute inset-0 bg-indigo-500/5 blur-3xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
            <CardContent className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-indigo-500/15 to-indigo-500/5 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-6 group-hover:scale-105 transition-transform duration-300 shadow-md">
                <FolderOpen className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-bold text-zinc-100 tracking-tight mb-2">No Projects Found</h3>
              <p className="text-xs text-zinc-400 mb-8 max-w-sm leading-relaxed font-medium">
                Connect and upload CSV datasets to explore them instantly using native, natural conversations with autonomous AI agents.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 w-full justify-center">
                <Button
                  onClick={() => setDialogOpen(true)}
                  className="gap-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white py-5 px-6 rounded-xl shadow-xl shadow-indigo-600/15 hover:-translate-y-0.5 transition-all duration-200 border border-indigo-500/25 cursor-pointer"
                >
                  Create Your First Project
                </Button>
                <Button
                  variant="outline"
                  onClick={handleCreateDemoProject}
                  disabled={isCreatingDemo}
                  className="gap-2 text-xs font-bold border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 py-5 px-5 rounded-xl transition-all duration-200 cursor-pointer"
                >
                  {isCreatingDemo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Try Sample Project
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <Card
                key={project.id}
                className="cursor-pointer border border-white/5 bg-zinc-900/20 backdrop-blur-md hover:border-indigo-500/30 hover:bg-zinc-900/40 transition-all duration-300 relative overflow-hidden group rounded-2xl shadow-lg flex flex-col justify-between"
                onClick={() => router.push(`/projects/${project.id}`)}
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

                <CardHeader className="p-5 pb-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition-transform duration-300 shrink-0 shadow-sm">
                        <Database className="h-5.5 w-5.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <CardTitle className="text-sm sm:text-base font-extrabold text-zinc-200 group-hover:text-indigo-400 transition-colors truncate tracking-tight">
                          {project.name}
                        </CardTitle>
                        <CardDescription className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-wider mt-0.5">
                          Created {new Date(project.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </CardDescription>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition-all duration-200 shrink-0 active:scale-95 border border-transparent hover:border-rose-500/10"
                      onClick={(e) => handleDeleteProjectClick(project.id, e)}
                      title="Delete Project"
                    >
                      <Trash2 className="h-4.5 w-4.5" />
                    </Button>
                  </div>
                </CardHeader>

                <div className="px-5 pb-5 pt-3 border-t border-white/5 flex items-center justify-between text-[11px] font-semibold text-zinc-400">
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>
                      {(project.tables?.length ?? 0) === 0
                        ? 'No Files'
                        : (project.tables?.length === 1 ? '1 CSV File' : `${project.tables?.length} CSV Files`)}
                    </span>
                  </div>

                  <span className="text-[10px] font-extrabold text-indigo-400 uppercase tracking-widest group-hover:translate-x-0.5 group-hover:text-indigo-300 transition-all duration-200 flex items-center gap-0.5">
                    Enter Workspace
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Delete Project AlertDialog */}
      <AlertDialog
        open={!!projectToDelete}
        onOpenChange={(open) => !open && setProjectToDelete(null)}
      >
        <AlertDialogContent className="bg-zinc-950/95 backdrop-blur-md border border-zinc-800 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-zinc-100 font-extrabold">
              Delete this project?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400 text-xs">
              This action cannot be undone. All uploaded CSV tables and saved conversation history for this project will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-zinc-800 bg-zinc-900/40 text-zinc-300 rounded-xl text-xs font-bold">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteProject}
              disabled={isDeletingProject}
              className="bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
            >
              {isDeletingProject ? 'Deleting...' : 'Delete Project'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <HomeContent />
    </Suspense>
  );
}
