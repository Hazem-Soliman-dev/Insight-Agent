'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Send, Bot, Trash2, Loader2, Coins, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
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
import { ThinkingUI } from './thinking-ui';
import { ResultDisplay } from './result-display';
import { agentApi, projectsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { toast } from 'sonner';
import type { Message, QueryHistoryItem, TableMetadata } from '@/types';
import { v4 as uuidv4 } from 'uuid';

interface ChatInterfaceProps {
  projectId: string;
  hasData: boolean;
  tables: TableMetadata[];
  onLoadSampleData?: () => Promise<void>;
  isLoadingSample?: boolean;
}

function buildStarterPrompts(tables: TableMetadata[]): string[] {
  if (tables.length === 0) return [];

  const prompts: string[] = [];
  const first = tables[0];
  const firstLabel = first.originalName.replace(/\.csv$/i, '');

  const findColumn = (cols: string[], pattern: RegExp) =>
    cols.find((c) => pattern.test(c.toLowerCase()));

  const numericCol = first.columns.find((c) =>
    /(amount|price|total|revenue|sales|cost|qty|quantity|count|value)/i.test(c),
  );
  const categoryCol = first.columns.find((c) =>
    /(category|segment|status|country|type|product|region|plan)/i.test(c),
  );
  const dateCol = first.columns.find((c) =>
    /(date|time|created|updated|month|year)/i.test(c),
  );

  if (tables.length >= 2) {
    const secondLabel = tables[1].originalName.replace(/\.csv$/i, '');
    const t2Num = findColumn(
      tables[1].columns,
      /(amount|price|total|revenue|sales|cost|value)/,
    );
    const t1Name = findColumn(first.columns, /(email|name|title)/);
    if (t1Name && t2Num) {
      prompts.push(
        `Show top ${firstLabel} by total ${t2Num.replace(/_/g, ' ')} from ${secondLabel} as a bar chart`,
      );
    } else {
      prompts.push(`Join ${firstLabel} and ${secondLabel} and summarize the top records`);
    }
  }

  if (numericCol && categoryCol) {
    prompts.push(
      `Compare total ${numericCol.replace(/_/g, ' ')} by ${categoryCol.replace(/_/g, ' ')} as a bar chart`,
    );
  } else if (categoryCol) {
    prompts.push(
      `Show record counts grouped by ${categoryCol.replace(/_/g, ' ')} as a pie chart`,
    );
  }

  if (dateCol && numericCol) {
    prompts.push(
      `Show ${numericCol.replace(/_/g, ' ')} trend over ${dateCol.replace(/_/g, ' ')} as a line chart`,
    );
  } else if (dateCol) {
    prompts.push(
      `Show activity trend over ${dateCol.replace(/_/g, ' ')}`,
    );
  }

  // Fallback prompts from remaining tables or general exploration
  if (prompts.length < 4 && tables.length >= 2) {
    const second = tables[1];
    const sLabel = second.originalName.replace(/\.csv$/i, '');
    const sNum = findColumn(second.columns, /(amount|price|total|revenue|sales|value)/);
    const sCat = findColumn(second.columns, /(category|segment|status|country|type)/);
    if (sNum && sCat) {
      prompts.push(
        `What is the total ${sNum.replace(/_/g, ' ')} by ${sCat.replace(/_/g, ' ')} in ${sLabel}?`,
      );
    }
    const sDate = findColumn(second.columns, /(date|time|created|updated|month|year)/);
    if (sDate && sNum && prompts.length < 4) {
      prompts.push(
        `Show ${sNum.replace(/_/g, ' ')} trend over ${sDate.replace(/_/g, ' ')} in ${sLabel} as a line chart`,
      );
    }
  }

  if (prompts.length < 4) {
    prompts.push(`Show the first 10 records from ${firstLabel}`);
  }
  if (prompts.length < 4) {
    prompts.push(`Give me a quick summary of ${firstLabel}`);
  }

  return Array.from(new Set(prompts)).slice(0, 4);
}

export function ChatInterface({
  projectId,
  hasData,
  tables,
  onLoadSampleData,
  isLoadingSample = false,
}: ChatInterfaceProps) {
  const { user, refreshUser } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [outOfCreditsHit, setOutOfCreditsHit] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const starterPrompts = useMemo(() => buildStarterPrompts(tables), [tables]);
  const isOutOfCredits = outOfCreditsHit || (user !== null && user.creditsBalance <= 0);

  // Load persisted chat messages when opening a project
  useEffect(() => {
    let active = true;

    const loadHistory = async () => {
      setIsLoadingHistory(true);
      try {
        const persisted = await projectsApi.getMessages(projectId);
        if (!active) return;
        setMessages(
          persisted.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            queryResult: m.queryResult ?? undefined,
            timestamp: new Date(m.createdAt),
          })),
        );
      } catch (error) {
        console.error('Failed to load project chat history:', error);
      } finally {
        if (active) setIsLoadingHistory(false);
      }
    };

    loadHistory();
    return () => {
      active = false;
    };
  }, [projectId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Reset banner once user buys more credits
  useEffect(() => {
    if (user && user.creditsBalance > 0 && outOfCreditsHit) {
      setOutOfCreditsHit(false);
    }
  }, [user, outOfCreditsHit]);

  const buildRecentHistory = (currentMessages: Message[]): QueryHistoryItem[] => {
    const turns: QueryHistoryItem[] = [];
    for (let i = 0; i < currentMessages.length; i++) {
      const msg = currentMessages[i];
      if (msg.role === 'user') {
        const next = currentMessages[i + 1];
        if (next?.role === 'assistant' && next.queryResult?.sql) {
          turns.push({ question: msg.content, sql: next.queryResult.sql });
        }
      }
    }
    return turns.slice(-2);
  };

  const handleQuerySubmit = async (question: string) => {
    if (!question.trim() || isLoading || !hasData) return;

    if (user && user.creditsBalance <= 0) {
      setOutOfCreditsHit(true);
      toast.error('You have run out of credits. Purchase a pack to continue.');
      return;
    }

    const recentHistory = buildRecentHistory(messages);
    const userMessage: Message = {
      id: uuidv4(),
      role: 'user',
      content: question.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await agentApi.query(
        projectId,
        userMessage.content,
        recentHistory,
      );

      const assistantMessage: Message = {
        id: uuidv4(),
        role: 'assistant',
        content: `Found ${result.rowCount} results in ${result.executionTime}ms`,
        queryResult: result,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
      refreshUser();
    } catch (error) {
      let errorMsg = 'An error occurred while processing your query.';
      const apiError = error as {
        response?: { status?: number; data?: { message?: unknown } };
      };
      if (apiError?.response?.data?.message) {
        errorMsg =
          typeof apiError.response.data.message === 'string'
            ? apiError.response.data.message
            : Array.isArray(apiError.response.data.message)
              ? String(apiError.response.data.message[0])
              : JSON.stringify(apiError.response.data.message);
      } else if (error instanceof Error) {
        errorMsg = error.message;
      }

      if (
        apiError?.response?.status === 403 &&
        errorMsg.toLowerCase().includes('credit')
      ) {
        setOutOfCreditsHit(true);
        refreshUser();
      }

      const errorMessage: Message = {
        id: uuidv4(),
        role: 'assistant',
        content: errorMsg,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = async () => {
    setIsClearing(true);
    try {
      await projectsApi.clearMessages(projectId);
      setMessages([]);
      setClearDialogOpen(false);
      toast.success('Chat history cleared');
    } catch {
      toast.error('Failed to clear chat history');
    } finally {
      setIsClearing(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    handleQuerySubmit(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex flex-col h-full relative overflow-hidden bg-transparent">
      {/* Subtle Top Bar when messages exist */}
      {messages.length > 0 && (
        <div className="flex items-center justify-between px-4 md:px-6 py-2.5 border-b border-white/5 bg-zinc-950/35 backdrop-blur-md shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
            Conversation History ({messages.length})
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setClearDialogOpen(true)}
            className="h-7 px-2.5 text-[10px] font-bold text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg gap-1.5 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Clear History
          </Button>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth" ref={scrollRef}>
        <div className="space-y-6 max-w-4xl mx-auto pb-36">
          {isLoadingHistory ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              <p className="text-xs font-semibold text-zinc-500">
                Loading conversation history...
              </p>
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-14 px-4 max-w-xl mx-auto">
              <div className="h-14 w-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mx-auto mb-6 shadow-inner animate-pulse-glow">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-zinc-200 tracking-tight mb-2">
                Analyze your dataset instantly
              </h3>
              <p className="text-xs text-zinc-400 mb-8 leading-relaxed font-medium">
                {hasData
                  ? 'Ask questions in plain English. I can JOIN your tables, run aggregations, and generate interactive charts you can export to CSV or PDF.'
                  : 'Upload CSV files from the sidebar, or load our ready-to-query E-Commerce sample dataset in one click.'}
              </p>

              {!hasData && onLoadSampleData && (
                <Button
                  onClick={onLoadSampleData}
                  disabled={isLoadingSample}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-6 py-5 rounded-xl gap-2 shadow-lg shadow-indigo-600/20 border border-indigo-500/30 cursor-pointer"
                >
                  {isLoadingSample ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {isLoadingSample
                    ? 'Loading Sample Datasets...'
                    : 'Load Sample E-Commerce Dataset'}
                </Button>
              )}

              {hasData && starterPrompts.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest text-left mb-1.5 ml-1">
                    Suggested Questions From Your Schema
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 text-left">
                    {starterPrompts.map((question, idx) => (
                      <Button
                        key={idx}
                        variant="outline"
                        className="text-xs justify-start py-4 px-4 rounded-xl border-zinc-800/80 bg-zinc-950/40 backdrop-blur-sm hover:border-indigo-500/40 hover:bg-indigo-500/5 text-zinc-300 hover:text-zinc-100 text-left whitespace-normal h-auto leading-normal font-semibold transition-all duration-200 cursor-pointer"
                        onClick={() => handleQuerySubmit(question)}
                        disabled={isLoading || isOutOfCredits}
                      >
                        {question}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            messages.map((message, idx) => (
              <div
                key={message.id}
                className={`flex gap-3.5 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {message.role === 'assistant' && (
                  <div className="flex-shrink-0 w-8.5 h-8.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                    <Bot className="h-4.5 w-4.5" />
                  </div>
                )}
                <div
                  className={`min-w-0 ${
                    message.role === 'user'
                      ? 'max-w-[85%] md:max-w-[70%] bg-gradient-to-r from-indigo-600 to-indigo-500 text-white rounded-2xl rounded-br-sm px-4.5 py-3 shadow-lg shadow-indigo-600/10 font-bold text-xs leading-relaxed'
                      : 'w-full max-w-full md:max-w-[90%] space-y-4'
                  }`}
                >
                  <div
                    className={
                      message.role === 'assistant'
                        ? 'text-xs text-zinc-200 leading-relaxed font-sans bg-zinc-900/40 backdrop-blur-md border border-white/5 rounded-2xl p-4.5 shadow-xl shadow-black/10'
                        : ''
                    }
                  >
                    {message.content}
                  </div>
                  {message.queryResult && (
                    <ResultDisplay
                      result={message.queryResult}
                      question={
                        messages
                          .slice(0, idx)
                          .reverse()
                          .find((m) => m.role === 'user')?.content || ''
                      }
                      onRecommendationClick={handleQuerySubmit}
                    />
                  )}
                </div>
                {message.role === 'user' && (
                  <div className="flex-shrink-0 w-8.5 h-8.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center text-xs font-extrabold text-indigo-400 shrink-0 shadow-sm">
                    {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                )}
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex gap-3.5">
              <div className="flex-shrink-0 w-8.5 h-8.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div className="flex-1 max-w-md">
                <ThinkingUI isThinking={isLoading} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Input Area + Out-of-Credits Inline Banner */}
      <div className="absolute bottom-0 left-0 right-0 border-t border-white/5 p-4 bg-zinc-950/70 backdrop-blur-md z-10 w-full shrink-0">
        <div className="max-w-4xl mx-auto space-y-2.5">
          {isOutOfCredits && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs font-semibold">
              <div className="flex items-center gap-2">
                <Coins className="h-4 w-4 text-amber-400 shrink-0" />
                <span>You&apos;re out of query credits. Top up to keep analyzing this project.</span>
              </div>
              <Button
                asChild
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold rounded-lg h-8 px-3.5 shrink-0"
              >
                <Link href={`/pricing?returnTo=${encodeURIComponent(`/projects/${projectId}`)}`}>
                  Buy Credits
                </Link>
              </Button>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="relative flex items-center shadow-lg shadow-black/30 rounded-2xl">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  !hasData
                    ? 'Upload CSV files or load sample data first...'
                    : isOutOfCredits
                      ? 'Purchase credits to run new queries...'
                      : 'Ask a question or follow up about your data...'
                }
                disabled={!hasData || isLoading || isOutOfCredits}
                className="pr-14 min-h-[54px] max-h-[120px] resize-none bg-zinc-900/50 backdrop-blur-md border border-white/5 hover:border-indigo-500/35 focus-visible:ring-1 focus-visible:ring-indigo-500/40 text-zinc-100 placeholder-zinc-500 rounded-2xl p-4.5 text-xs scrollbar-none"
                rows={1}
              />
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || isLoading || !hasData || isOutOfCredits}
                className="absolute right-3 h-8.5 w-8.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/20 transition-all duration-250 shrink-0 active:scale-95 disabled:opacity-35 border border-indigo-500/20 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </div>
      </div>

      {/* Clear History Confirmation */}
      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent className="bg-zinc-950/95 backdrop-blur-md border border-zinc-800 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-zinc-100 font-extrabold">
              Clear conversation history?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400 text-xs">
              This will permanently remove all saved messages and charts in this project. Your uploaded CSV datasets will remain untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-zinc-800 bg-zinc-900/40 text-zinc-300 rounded-xl text-xs font-bold">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearHistory}
              disabled={isClearing}
              className="bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
            >
              {isClearing ? 'Clearing...' : 'Clear History'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
