import { useState, useRef, useEffect, useMemo, memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Sparkles,
  ArrowUp,
  RotateCcw,
  Loader2,
  AlertCircle,
  RefreshCw,
  Download,
  Copy,
  Check,
  FileText,
  FileSpreadsheet,
  FileType,
  ChevronDown,
  Plus,
  Mic,
  MicOff,
} from 'lucide-react';
import { assistantService, type AssistantMessage, type ExportFormat } from '../../services/assistantService';
import { useAssistantStore } from '../../stores/assistantStore';
import AssistantChartBlock from './AssistantChartBlock';
import { cn } from '../../utils';

const STARTER_PROMPTS = [
  'Show me this month’s employee utilization and who is over capacity.',
  'What are our delivery risks and overdue tasks this week?',
  'List my assigned tasks and pending leave requests.',
  'Summarize organization performance and active review cycles.',
];

interface AssistantChatProps {
  compact?: boolean;
  className?: string;
}

interface MessageItemProps {
  msg: AssistantMessage;
  idx: number;
  compact: boolean;
  loading: boolean;
  onRetry: (idx: number) => void;
  chatTitle?: string;
}

const MessageItem = memo(function MessageItem({
  msg,
  idx,
  compact,
  loading,
  onRetry,
  chatTitle,
}: MessageItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const handleExport = async (fmt: ExportFormat) => {
    setMenuOpen(false);
    setExporting(fmt);
    try {
      await assistantService.exportResponse(msg.content, fmt, chatTitle);
    } finally {
      setExporting(null);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const markdownComponents = useMemo(
    () => ({
      pre({ children }: { children?: React.ReactNode }) {
        return <>{children}</>;
      },
      code({
        className: codeClass,
        children,
        ...props
      }: React.ComponentPropsWithoutRef<'code'>) {
        const lang = /language-(\w+)/.exec(codeClass || '')?.[1];
        const raw = String(children).replace(/\n$/, '');
        if (lang === 'chart') {
          return <AssistantChartBlock specJson={raw} compact={compact} />;
        }
        if (!codeClass) {
          return (
            <code className={codeClass} {...props}>
              {children}
            </code>
          );
        }
        return (
          <pre className="overflow-x-auto p-3 rounded-xl bg-slate-900 text-slate-100 text-xs">
            <code className={codeClass} {...props}>
              {children}
            </code>
          </pre>
        );
      },
    }),
    [compact]
  );

  return (
    <div
      className={cn(
        'group flex flex-col gap-1.5',
        msg.role === 'user' ? 'items-end' : 'items-start'
      )}
    >
      <div
        className={cn(
          'rounded-2xl px-4 py-3 text-sm shadow-2xs',
          msg.role === 'user'
            ? 'bg-blue-600 text-white max-w-[85%]'
            : 'bg-slate-50 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 text-slate-800 dark:text-slate-100 prose prose-sm dark:prose-invert w-full max-w-[92%]'
        )}
      >
        {msg.role === 'user' ? (
          <p className="whitespace-pre-wrap">{msg.content}</p>
        ) : (
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {msg.content}
          </ReactMarkdown>
        )}
      </div>

      {/* Action Bar */}
      {msg.role === 'user' ? (
        <button
          type="button"
          onClick={() => onRetry(idx)}
          disabled={loading}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-all cursor-pointer"
          title="Retry this query"
        >
          <RefreshCw size={11} />
          <span>Retry</span>
        </button>
      ) : (
        <div className="flex items-center gap-1.5 px-1">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Copy response"
          >
            {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              title="Download response"
              aria-expanded={menuOpen}
            >
              {exporting ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
              <span>{exporting ? `Exporting ${exporting.toUpperCase()}...` : 'Download'}</span>
              <ChevronDown size={11} className={cn('transition-transform', menuOpen && 'rotate-180')} />
            </button>

            {/* Opens upward so it is never clipped on the bottom-most message */}
            {menuOpen && (
              <div className="absolute left-0 bottom-full mb-1.5 z-40 w-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1 text-xs">
                <button
                  type="button"
                  onClick={() => void handleExport('word')}
                  className="w-full flex items-center gap-2 text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <FileType size={13} className="text-blue-600" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport('pdf')}
                  className="w-full flex items-center gap-2 text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <FileText size={13} className="text-red-500" />
                  <span>PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport('excel')}
                  className="w-full flex items-center gap-2 text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <FileSpreadsheet size={13} className="text-emerald-600" />
                  <span>Excel (.xlsx)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export default function AssistantChat({ compact = false, className }: AssistantChatProps) {
  const { conversations, activeId, startNewChat, setActiveMessages } = useAssistantStore();
  const activeConversation = conversations.find((c) => c.id === activeId);
  const messages = activeConversation?.messages ?? [];

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, activeId]);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [plusMenuOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
    };
  }, []);

  const toggleVoiceInput = () => {
    if (!speechSupported) return;
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const submitMessages = async (nextMessages: AssistantMessage[]) => {
    if (nextMessages.length === 0 || loading) return;

    setError(null);
    setActiveMessages(nextMessages);
    setLoading(true);

    try {
      const res = await assistantService.chat(
        nextMessages.map(({ role, content }) => ({ role, content }))
      );
      setActiveMessages([
        ...nextMessages,
        { role: 'assistant', content: res.reply, tools_used: res.tools_used },
      ]);
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.message ||
        'Unable to reach AI Assistant.';
      setError(String(detail));
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setInput('');
    await submitMessages([...messages, { role: 'user', content: trimmed }]);
  };

  const retryMessage = (idx: number) => {
    if (loading) return;
    const target = messages[idx];
    if (!target || target.role !== 'user') return;
    void submitMessages(messages.slice(0, idx + 1));
  };

  const retryLast = () => {
    if (loading || messages.length === 0) return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const idx = messages.length - 1 - lastUserIdx;
    void submitMessages(messages.slice(0, idx + 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className={cn('flex flex-col h-full bg-white dark:bg-slate-900', className)}>
      {/* Toolbar (shown in compact widget when a chat is active) */}
      {compact && messages.length > 0 && (
        <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          <span className="truncate max-w-[210px]">{activeConversation?.title}</span>
          <button
            type="button"
            onClick={() => {
              startNewChat();
              setError(null);
            }}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer flex-shrink-0"
          >
            <RotateCcw size={12} />
            New chat
          </button>
        </div>
      )}

      {/* Messages */}
      <div className={cn('flex-1 overflow-y-auto', compact ? 'p-3' : 'px-4 sm:px-8 pt-6 pb-8')}>
        <div className={cn('space-y-5 mx-auto', compact ? 'w-full' : 'max-w-4xl h-full')}>
          {messages.length === 0 ? (
            <div
              className={cn(
                'h-full flex flex-col items-center justify-center text-center mx-auto',
                compact ? 'max-w-md py-4' : 'max-w-2xl py-8'
              )}
            >
              <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
                <Sparkles size={22} />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Ask AI Assistant
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5 max-w-md">
                Query live projects, utilization, delivery risks, attendance, leave, and performance
                using your account permissions.
              </p>
              <div
                className={cn(
                  'w-full gap-2.5',
                  compact ? 'flex flex-col' : 'grid grid-cols-1 sm:grid-cols-2'
                )}
              >
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="w-full text-left text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/70 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <MessageItem
                key={`${idx}-${msg.role}`}
                msg={msg}
                idx={idx}
                compact={compact}
                loading={loading}
                onRetry={retryMessage}
                chatTitle={activeConversation?.title}
              />
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
              <Loader2 size={14} className="animate-spin text-blue-600" />
              <span>Querying MCP tools...</span>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-xl p-3">
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
                <span className="break-words">{error}</span>
              </div>
              <button
                type="button"
                onClick={retryLast}
                disabled={loading || messages.length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-medium flex-shrink-0 transition-colors cursor-pointer"
              >
                <RefreshCw size={12} />
                Retry
              </button>
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Pill Input Bar */}
      <div className={cn('bg-white dark:bg-slate-900', compact ? 'px-3 pb-3 pt-1' : 'px-4 sm:px-8 pb-5 pt-2')}>
        <form
          onSubmit={handleSubmit}
          className={cn(
            'relative flex items-center gap-1.5 mx-auto rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-800/90 px-2.5 py-1.5 shadow-sm focus-within:ring-2 focus-within:ring-blue-500/40 focus-within:border-blue-500 transition-all',
            compact ? 'w-full' : 'max-w-4xl'
          )}
        >
          {/* Left + Quick Actions Button */}
          <div className="relative" ref={plusMenuRef}>
            <button
              type="button"
              onClick={() => setPlusMenuOpen((v) => !v)}
              disabled={loading}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
              title="Quick actions"
              aria-label="Quick actions"
            >
              <Plus size={18} />
            </button>

            {plusMenuOpen && (
              <div className="absolute left-0 bottom-full mb-2.5 z-40 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPlusMenuOpen(false);
                    startNewChat();
                    setError(null);
                  }}
                  className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium cursor-pointer"
                >
                  <RotateCcw size={13} className="text-blue-600" />
                  <span>New Chat</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Prompts
                </div>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      void sendMessage(prompt);
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 line-clamp-1 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Borderless Input */}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? 'Listening...' : 'Ask AI Assistant'}
            disabled={loading}
            className="flex-1 min-w-0 bg-transparent text-sm px-2 py-1.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 !border-0 !outline-none !ring-0 !shadow-none focus:!border-0 focus:!outline-none focus:!ring-0 focus:!shadow-none"
          />

          {/* Voice Mic Button */}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={loading}
              className={cn(
                'w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer',
                listening
                  ? 'bg-red-500/15 text-red-500 animate-pulse'
                  : 'text-slate-500 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/70'
              )}
              title={listening ? 'Stop voice input' : 'Voice input'}
              aria-label={listening ? 'Stop voice input' : 'Voice input'}
            >
              {listening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          )}

          {/* Circular Blue Send Button */}
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/40 text-white transition-colors cursor-pointer flex-shrink-0 shadow-xs"
            title="Send"
            aria-label="Send message"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={17} strokeWidth={2.5} />}
          </button>
        </form>
      </div>
    </div>
  );
}
