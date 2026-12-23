import { api } from './api';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
  tools_used?: string[];
}

export interface AssistantChatResponse {
  reply: string;
  tools_used: string[];
}

export interface McpToolInfo {
  name: string;
  description: string;
}

export type ExportFormat = 'word' | 'pdf' | 'excel';

export const assistantService = {
  chat: (messages: Pick<AssistantMessage, 'role' | 'content'>[]) =>
    api.post<AssistantChatResponse>('/assistant/chat', { messages }).then((r) => r.data),

  listTools: () =>
    api.get<{ tools: McpToolInfo[] }>('/assistant/tools').then((r) => r.data.tools),

  exportResponse: async (content: string, format: ExportFormat, title?: string) => {
    const res = await api.post(
      '/assistant/export',
      { content, format, title: title || 'AI Assistant Report' },
      { responseType: 'blob' }
    );
    const ext = format === 'pdf' ? 'pdf' : format === 'excel' ? 'xlsx' : 'doc';
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `assistant-response.${ext}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
