export type ConversationType = 'DIRECT' | 'GROUP';

export interface ChatParticipantPreview {
  id: string;
  name: string;
  user_type: string;
  is_me: boolean;
  role: 'MEMBER' | 'ADMIN';
}

export interface ChatConversationItem {
  id: string;
  type: ConversationType;
  title: string;
  display_title: string;
  last_message_at?: string | null;
  last_message_preview: string;
  is_archived: boolean;
  unread_count: number;
  is_pinned: boolean;
  is_muted: boolean;
  participant_count: number;
  participants_preview: ChatParticipantPreview[];
  created_at: string;
  updated_at: string;
}

export interface ChatReplyPreview {
  id: string;
  sender_name: string;
  body: string;
}

export interface ChatMessageItem {
  id: string;
  client_temp_id?: string | null;
  conversation: string;
  sender?: string | number | null;
  sender_name: string;
  is_mine: boolean;
  reply_to?: string | null;
  reply_preview?: ChatReplyPreview | null;
  body: string;
  message_type: 'TEXT' | 'SYSTEM';
  is_edited: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatDirectoryMember {
  id: string;
  name: string;
  user_type: string;
  email: string;
}

export interface CreateConversationPayload {
  type: ConversationType;
  title?: string;
  member_ids: string[];
}
