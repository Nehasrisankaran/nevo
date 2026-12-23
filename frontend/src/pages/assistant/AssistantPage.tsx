import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Sparkles,
  Wrench,
  ShieldCheck,
  Info,
  X,
  Plus,
  MessageSquare,
  Trash2,
  PanelLeft,
  Pin,
} from 'lucide-react';
import AssistantChat from '../../components/assistant/AssistantChat';
import { assistantService } from '../../services/assistantService';
import { useAssistantStore, type AssistantConversation } from '../../stores/assistantStore';
import { cn } from '../../utils';

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export default function AssistantPage() {
  const [showToolsInfo, setShowToolsInfo] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<AssistantConversation | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const {
    conversations,
    activeId,
    startNewChat,
    selectConversation,
    togglePinConversation,
    deleteConversation,
  } = useAssistantStore();

  const pinnedChats = conversations.filter((c) => c.pinned);
  const recentChats = conversations.filter((c) => !c.pinned);

  const { data: tools = [], isLoading, error } = useQuery({
    queryKey: ['assistantMcpTools'],
    queryFn: assistantService.listTools,
    enabled: showToolsInfo,
    retry: false,
  });

  useEffect(() => {
    if (!showToolsInfo) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowToolsInfo(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showToolsInfo]);

  useEffect(() => {
    if (!pendingDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingDelete(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDelete]);

  const renderConversationItem = (conv: AssistantConversation) => {
    const isActive = conv.id === activeId;
    return (
      <div
        key={conv.id}
        onClick={() => selectConversation(conv.id)}
        className={cn(
          'group flex items-start justify-between gap-1.5 px-2.5 py-2 rounded-xl cursor-pointer transition-colors',
          isActive
            ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
        )}
      >
        <div className="flex items-start gap-2 min-w-0">
          <MessageSquare
            size={14}
            className={cn(
              'mt-0.5 flex-shrink-0',
              isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
            )}
          />
          <div className="min-w-0">
            <div className="text-xs font-medium truncate">{conv.title}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {formatShortTime(conv.updatedAt)} · {conv.messages.length} msgs
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePinConversation(conv.id);
            }}
            className={cn(
              'p-1 rounded-lg transition-all cursor-pointer',
              conv.pinned
                ? 'text-blue-600 dark:text-blue-400 opacity-100 hover:bg-blue-500/10'
                : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400'
            )}
            title={conv.pinned ? 'Unpin conversation' : 'Pin conversation'}
            aria-label={conv.pinned ? 'Unpin conversation' : 'Pin conversation'}
          >
            <Pin size={13} className={conv.pinned ? 'fill-current' : ''} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPendingDelete(conv);
            }}
            className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-red-500 transition-opacity cursor-pointer"
            title="Delete conversation"
            aria-label="Delete conversation"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full w-full flex bg-white dark:bg-slate-900 overflow-hidden">
      {/* Edge-to-edge History Sidebar */}
      {sidebarOpen && (
        <aside className="w-64 flex-shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-col">
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-800/80">
            <button
              type="button"
              onClick={startNewChat}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              <Plus size={15} />
              New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-3">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-400 px-2 py-6 text-center">
                Your last 5 conversations will appear here.
              </p>
            ) : (
              <>
                {pinnedChats.length > 0 && (
                  <div className="mb-2">
                    <div className="px-2 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1">
                      <Pin size={11} className="fill-current" />
                      Pinned ({pinnedChats.length})
                    </div>
                    <div className="space-y-0.5">
                      {pinnedChats.map(renderConversationItem)}
                    </div>
                  </div>
                )}

                <div>
                  <div className="px-2 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent Chats ({recentChats.length}/5)
                  </div>
                  {recentChats.length === 0 ? (
                    <p className="text-[11px] text-slate-400 px-2 py-2">
                      No unpinned recent chats.
                    </p>
                  ) : (
                    <div className="space-y-0.5">
                      {recentChats.map(renderConversationItem)}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      )}

      {/* Full-fit Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Compact Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={sidebarOpen ? 'Hide chat history' : 'Show chat history'}
              aria-label="Toggle chat history"
            >
              <PanelLeft size={17} />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles size={17} className="text-blue-600 flex-shrink-0" />
              <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                AI Assistant
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 relative" ref={popoverRef}>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <ShieldCheck size={13} />
              Read-Only MCP
            </span>

            <button
              type="button"
              onClick={() => setShowToolsInfo((prev) => !prev)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 transition-colors cursor-pointer"
              title="View available MCP tools"
              aria-label="View available MCP tools"
              aria-expanded={showToolsInfo}
            >
              <Info size={16} />
            </button>

            {showToolsInfo && (
              <div className="absolute right-0 top-10 z-40 w-80 sm:w-96 max-h-[70vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Wrench size={15} className="text-blue-600" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      MCP Tools {!isLoading && !error ? `(${tools.length})` : ''}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowToolsInfo(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Close MCP tools"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {isLoading && (
                    <p className="text-xs text-slate-400 px-1 py-2">Discovering MCP tools...</p>
                  )}
                  {error && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 px-1 py-2">
                      MCP server is currently offline.
                    </p>
                  )}
                  {tools.map((t) => (
                    <div
                      key={t.name}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60"
                    >
                      <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {t.name}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {t.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full-fit Chat Area */}
        <AssistantChat className="flex-1 min-h-0" />
      </div>

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-chat-title"
        >
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setPendingDelete(null)}
          />
          <div className="relative w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl p-6">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-4">
                <Trash2 size={22} className="text-red-600 dark:text-red-400" />
              </div>
              <h3
                id="delete-chat-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Delete conversation?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                This will permanently remove{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  “{pendingDelete.title}”
                </span>{' '}
                ({pendingDelete.messages.length} messages) from your chat history.
              </p>

              <div className="flex items-center gap-2.5 w-full mt-5">
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="flex-1 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteConversation(pendingDelete.id);
                    setPendingDelete(null);
                  }}
                  className="flex-1 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
