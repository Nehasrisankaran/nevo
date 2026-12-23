import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AssistantMessage } from '../services/assistantService';

const MAX_RECENT_CONVERSATIONS = 5;

export interface AssistantConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: AssistantMessage[];
  pinned?: boolean;
}

interface AssistantState {
  conversations: AssistantConversation[];
  activeId: string | null;
  startNewChat: () => void;
  selectConversation: (id: string) => void;
  setActiveMessages: (messages: AssistantMessage[]) => string;
  togglePinConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
}

function deriveTitle(messages: AssistantMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user');
  if (!firstUser) return 'New conversation';
  const text = firstUser.content.trim().replace(/\s+/g, ' ');
  return text.length > 44 ? `${text.slice(0, 44)}…` : text;
}

function generateId(): string {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sortAndTrim(list: AssistantConversation[]): AssistantConversation[] {
  const pinned = list
    .filter((c) => c.pinned)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const recent = list
    .filter((c) => !c.pinned)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_RECENT_CONVERSATIONS);
  return [...pinned, ...recent];
}

export const useAssistantStore = create<AssistantState>()(
  persist(
    (set, get) => ({
      conversations: [],
      activeId: null,

      startNewChat: () => set({ activeId: null }),

      selectConversation: (id) => set({ activeId: id }),

      setActiveMessages: (messages) => {
        const { activeId, conversations } = get();
        const id = activeId ?? generateId();
        const existing = conversations.find((c) => c.id === id);
        const now = new Date().toISOString();
        const updated: AssistantConversation = {
          id,
          title: deriveTitle(messages),
          updatedAt: now,
          messages,
          pinned: existing?.pinned ?? false,
        };

        const remaining = conversations.filter((c) => c.id !== id);
        const nextList = sortAndTrim([updated, ...remaining]);

        set({
          conversations: nextList,
          activeId: id,
        });
        return id;
      },

      togglePinConversation: (id) => {
        const { conversations } = get();
        const next = conversations.map((c) =>
          c.id === id ? { ...c, pinned: !c.pinned } : c
        );
        set({ conversations: sortAndTrim(next) });
      },

      deleteConversation: (id) => {
        const { conversations, activeId } = get();
        const nextList = conversations.filter((c) => c.id !== id);
        set({
          conversations: nextList,
          activeId: activeId === id ? (nextList[0]?.id ?? null) : activeId,
        });
      },
    }),
    { name: 'workmate-assistant-history' }
  )
);
