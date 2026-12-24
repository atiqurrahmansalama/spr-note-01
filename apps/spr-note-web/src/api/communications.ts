import { fetchWithAuth } from '@/utils/authService';
import type {
  ChatConversationItem,
  ChatDirectoryMember,
  ChatMessageItem,
  CreateConversationPayload,
} from '@/modules/communications/types';

const BASE_URL = '/api/v1/helpdesk/chat';

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (!res.ok) {
    let errText = fallbackMsg;
    try {
      const data = await res.json();
      errText = data?.detail || data?.error || data?.message || errText;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errText);
  }
  return res.json() as Promise<T>;
}

export async function getChatConversations(params: {
  type?: string;
  search?: string;
  unread_only?: boolean;
} = {}): Promise<ChatConversationItem[]> {
  const qs = new URLSearchParams();
  if (params.type && params.type !== 'ALL') qs.set('type', params.type);
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  if (params.unread_only) qs.set('unread_only', 'true');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetchWithAuth(`${BASE_URL}/conversations/${suffix}`);
  return parseJsonOrThrow<ChatConversationItem[]>(res, 'Failed to load conversations');
}

export async function createChatConversation(
  payload: CreateConversationPayload
): Promise<ChatConversationItem> {
  const res = await fetchWithAuth(`${BASE_URL}/conversations/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<ChatConversationItem>(res, 'Failed to start conversation');
}

export async function getChatMessages(
  conversationId: string,
  after?: string
): Promise<ChatMessageItem[]> {
  const qs = after ? `?after=${encodeURIComponent(after)}` : '';
  const res = await fetchWithAuth(`${BASE_URL}/conversations/${conversationId}/messages/${qs}`);
  return parseJsonOrThrow<ChatMessageItem[]>(res, 'Failed to load messages');
}

export async function sendChatMessage(
  conversationId: string,
  body: string,
  reply_to?: string | null,
  client_temp_id?: string
): Promise<ChatMessageItem> {
  const res = await fetchWithAuth(`${BASE_URL}/conversations/${conversationId}/messages/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      body,
      reply_to: reply_to || undefined,
      client_temp_id: client_temp_id || crypto.randomUUID(),
    }),
  });
  return parseJsonOrThrow<ChatMessageItem>(res, 'Failed to send message');
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await fetchWithAuth(`${BASE_URL}/conversations/${conversationId}/read/`, { method: 'POST' });
}

export async function toggleConversationPin(
  conversationId: string
): Promise<{ ok: boolean; is_pinned: boolean }> {
  const res = await fetchWithAuth(`${BASE_URL}/conversations/${conversationId}/toggle-pin/`, {
    method: 'POST',
  });
  return parseJsonOrThrow<{ ok: boolean; is_pinned: boolean }>(res, 'Failed to toggle pin');
}

export async function getChatDirectory(): Promise<ChatDirectoryMember[]> {
  const res = await fetchWithAuth(`${BASE_URL}/directory/`);
  return parseJsonOrThrow<ChatDirectoryMember[]>(res, 'Failed to load members');
}
