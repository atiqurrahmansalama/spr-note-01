import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import {
  ArrowLeftIcon,
  CloseIcon,
  MessageSquareIcon,
  PinIcon,
  PlusIcon,
  SendIcon,
  SpinnerIcon,
  UsersIcon,
} from '@/components/ui/Icons';
import { useRightSidebar } from '@/context/RightSidebarContext';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import {
  createChatConversation,
  getChatConversations,
  getChatDirectory,
  getChatMessages,
  markConversationRead,
  sendChatMessage,
  toggleConversationPin,
} from '@/api/communications';
import { NewConversationDrawer } from './components/NewConversationDrawer';
import type {
  ChatConversationItem,
  ChatDirectoryMember,
  ChatMessageItem,
  CreateConversationPayload,
} from './types';
import { useCommunicationsTranslation } from './locales';

type ConvFilter = 'ALL' | 'DIRECT' | 'GROUP' | 'UNREAD';

/**
 * CommunicationsHubView
 * Enterprise In-App Messaging App (Phase 1 MVP).
 * Borderless, @container-responsive split-pane chat workspace with smart polling,
 * reply threading, read receipts, pinning, and global search integration.
 */
export const CommunicationsHubView: React.FC = () => {
  const { t, formatNumber, formatDate } = useCommunicationsTranslation();
  const { activeTenantId } = useTenant();
  const { showToast } = useToast();
  const { openRightSidebar, closeRightSidebar } = useRightSidebar();
  const [globalQuery] = useGlobalPageSearch();

  const [filter, setFilter] = useState<ConvFilter>('ALL');
  const [conversations, setConversations] = useState<ChatConversationItem[]>([]);
  const [directory, setDirectory] = useState<ChatDirectoryMember[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingConvs, setLoadingConvs] = useState<boolean>(true);
  const [loadingMsgs, setLoadingMsgs] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>('');
  const [replyTo, setReplyTo] = useState<ChatMessageItem | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const latestMsgTimeRef = useRef<string | undefined>(undefined);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId]
  );

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingConvs(true);
      try {
        const list = await getChatConversations({
          type: filter === 'DIRECT' || filter === 'GROUP' ? filter : 'ALL',
          unread_only: filter === 'UNREAD',
          search: globalQuery,
        });
        setConversations(list);
      } catch (err: any) {
        if (!silent) showToast(err?.message || 'Failed to load conversations', 'error');
      } finally {
        if (!silent) setLoadingConvs(false);
      }
    },
    [filter, globalQuery, activeTenantId, showToast]
  );

  const loadMessages = useCallback(
    async (convId: string, incremental = false) => {
      if (!incremental) setLoadingMsgs(true);
      try {
        const after = incremental ? latestMsgTimeRef.current : undefined;
        const data = await getChatMessages(convId, after);
        if (incremental) {
          if (data.length > 0) {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const fresh = data.filter((m) => !seen.has(m.id));
              return fresh.length > 0 ? [...prev, ...fresh] : prev;
            });
            latestMsgTimeRef.current = data[data.length - 1].created_at;
            void markConversationRead(convId);
            void loadConversations(true);
          }
        } else {
          setMessages(data);
          latestMsgTimeRef.current = data.length > 0 ? data[data.length - 1].created_at : undefined;
          void markConversationRead(convId);
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
          );
        }
      } catch {
        // silent poll failure keeps existing view intact
      } finally {
        if (!incremental) setLoadingMsgs(false);
      }
    },
    [loadConversations]
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    getChatDirectory().then(setDirectory).catch(() => setDirectory([]));
  }, [activeTenantId]);

  useEffect(() => {
    if (selectedId) {
      setReplyTo(null);
      latestMsgTimeRef.current = undefined;
      void loadMessages(selectedId, false);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadMessages]);

  // Smart lightweight polling every 3.5s while tab is visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadConversations(true);
      if (selectedId) {
        void loadMessages(selectedId, true);
      }
    }, 3500);
    return () => window.clearInterval(timer);
  }, [loadConversations, loadMessages, selectedId]);

  useGlobalRefreshListener(() => {
    void loadConversations();
    if (selectedId) void loadMessages(selectedId, false);
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCreateConversation = async (payload: CreateConversationPayload) => {
    const created = await createChatConversation(payload);
    await loadConversations(true);
    setSelectedId(created.id);
  };

  const openNewChatDrawer = () => {
    openRightSidebar({
      drawerKey: 'chat-new-conversation',
      title: t('newChat', 'New Chat'),
      width: 'md',
      content: (
        <NewConversationDrawer
          key="chat-new-drawer"
          members={directory}
          onCreate={handleCreateConversation}
          onClose={closeRightSidebar}
        />
      ),
    });
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedId || !draft.trim() || sending) return;
    const text = draft.trim();
    const replyTarget = replyTo;
    setDraft('');
    setReplyTo(null);
    setSending(true);
    try {
      const sent = await sendChatMessage(selectedId, text, replyTarget?.id || null);
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      latestMsgTimeRef.current = sent.created_at;
      void loadConversations(true);
    } catch (err: any) {
      setDraft(text);
      setReplyTo(replyTarget);
      showToast(err?.message || 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleTogglePin = async () => {
    if (!activeConversation) return;
    try {
      const res = await toggleConversationPin(activeConversation.id);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id ? { ...c, is_pinned: res.is_pinned } : c
        )
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update pin state', 'error');
    }
  };

  const filterChips: Array<{ id: ConvFilter; label: string }> = [
    { id: 'ALL', label: t('filterAll', 'All') },
    { id: 'DIRECT', label: t('filterDirect', 'Direct') },
    { id: 'GROUP', label: t('filterGroup', 'Groups') },
    { id: 'UNREAD', label: t('filterUnread', 'Unread') },
  ];

  return (
    <PageContainer className="h-[calc(100vh-110px)] flex flex-col !py-3">
      <div className="@container flex-1 min-h-0 grid grid-cols-1 @[760px]:grid-cols-12 gap-4">
        {/* Left Pane: Conversation List */}
        <aside
          className={`@[760px]:col-span-4 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col min-h-0 overflow-hidden ${
            selectedId ? 'hidden @[760px]:flex' : 'flex'
          }`}
        >
          <div className="p-4 space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquareIcon className="w-5 h-5 theme-accent shrink-0" />
                <span className="text-sm font-bold theme-text-primary truncate">
                  Communications
                </span>
              </div>
              <CustomButton
                type="button"
                variant="primary"
                size="xs"
                icon={PlusIcon}
                onClick={openNewChatDrawer}
              >
                {t('newChat', 'New Chat')}
              </CustomButton>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {filterChips.map((chip) => {
                const active = filter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter(chip.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border-0 cursor-pointer transition-colors ${
                      active
                        ? 'theme-bg-accent theme-accent-text'
                        : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-3 space-y-1">
            {loadingConvs && conversations.length === 0 ? (
              <div className="py-12 flex justify-center">
                <SpinnerIcon className="w-5 h-5 animate-spin theme-accent" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs font-bold theme-text-primary">
                  {t('noConversationsTitle', 'No Conversations Yet')}
                </p>
                <p className="text-[11px] theme-text-secondary leading-relaxed">
                  {t(
                    'noConversationsDesc',
                    'Start a direct message or group channel with campus staff and teachers.'
                  )}
                </p>
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full p-3 rounded-2xl border-0 flex items-start justify-between gap-2.5 text-start transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--accent-main)]/15 dark:bg-[var(--accent-main)]/25'
                        : 'hover:theme-bg-app'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl theme-bg-app flex items-center justify-center shrink-0 font-bold text-xs theme-accent">
                        {conv.type === 'GROUP' ? (
                          <UsersIcon className="w-4 h-4" />
                        ) : (
                          conv.display_title.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold theme-text-primary truncate">
                            {conv.display_title}
                          </span>
                          {conv.is_pinned && (
                            <PinIcon className="w-3 h-3 theme-accent shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] theme-text-secondary truncate mt-0.5">
                          {conv.last_message_preview || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {conv.last_message_at && (
                        <span className="text-[10px] font-mono theme-text-secondary">
                          {formatDate(conv.last_message_at)}
                        </span>
                      )}
                      {conv.unread_count > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full theme-bg-accent theme-accent-text text-[10px] font-bold flex items-center justify-center">
                          {formatNumber(conv.unread_count)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat Window */}
        <section
          className={`@[760px]:col-span-8 rounded-3xl theme-bg-surface border-0 shadow-xs flex flex-col min-h-0 overflow-hidden ${
            selectedId ? 'flex' : 'hidden @[760px]:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                variant="minimal"
                size="md"
                icon={MessageSquareIcon}
                iconVariant="accent"
                title={t('selectConversationTitle', 'Select a Conversation')}
                description={t(
                  'selectConversationDesc',
                  'Choose a thread on the left or start a new chat.'
                )}
                action={{
                  label: t('newChat', 'New Chat'),
                  icon: PlusIcon,
                  variant: 'primary',
                  onClick: openNewChatDrawer,
                }}
              />
            </div>
          ) : (
            <>
              {/* Active Chat Header */}
              <div className="px-4 py-3 flex items-center justify-between gap-3 shrink-0 theme-bg-app/50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="@[760px]:hidden p-1.5 rounded-xl theme-bg-surface border-0 cursor-pointer shrink-0"
                    aria-label={t('backToList', 'Back')}
                  >
                    <ArrowLeftIcon className="w-4 h-4 theme-text-primary rtl:rotate-180" />
                  </button>
                  <div className="w-9 h-9 rounded-xl bg-[var(--accent-main)]/15 theme-accent flex items-center justify-center shrink-0 font-bold text-xs">
                    {activeConversation.type === 'GROUP' ? (
                      <UsersIcon className="w-4 h-4" />
                    ) : (
                      activeConversation.display_title.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold theme-text-primary truncate">
                      {activeConversation.display_title}
                    </h3>
                    <span className="text-[11px] theme-text-secondary">
                      {activeConversation.type === 'GROUP'
                        ? t('membersCount', '{{count}} members', {
                            count: formatNumber(activeConversation.participant_count),
                          })
                        : t('directChatType', 'Direct Message')}
                    </span>
                  </div>
                </div>

                <CustomButton
                  type="button"
                  variant={activeConversation.is_pinned ? 'secondary' : 'ghost'}
                  size="xs"
                  icon={PinIcon}
                  onClick={() => void handleTogglePin()}
                >
                  {activeConversation.is_pinned
                    ? t('unpinChat', 'Unpin')
                    : t('pinChat', 'Pin')}
                </CustomButton>
              </div>

              {/* Messages Stream */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
                {loadingMsgs && messages.length === 0 ? (
                  <div className="py-12 flex justify-center">
                    <SpinnerIcon className="w-5 h-5 animate-spin theme-accent" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center text-xs theme-text-secondary">
                    {t('noMessagesYet', 'No messages yet. Say Assalamu Alaikum to start the conversation.')}
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      onDoubleClick={() => setReplyTo(msg)}
                      className={`flex ${msg.is_mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs space-y-1 shadow-2xs ${
                          msg.is_mine
                            ? 'theme-bg-accent theme-accent-text'
                            : 'theme-bg-app theme-text-primary'
                        }`}
                      >
                        {!msg.is_mine && activeConversation.type === 'GROUP' && (
                          <div className="text-[10px] font-bold opacity-80">
                            {msg.sender_name}
                          </div>
                        )}
                        {msg.reply_preview && (
                          <div
                            className={`px-2 py-1 rounded-lg text-[10px] truncate ${
                              msg.is_mine ? 'bg-black/15' : 'theme-bg-surface'
                            }`}
                          >
                            <span className="font-bold">{msg.reply_preview.sender_name}: </span>
                            <span className="opacity-80">{msg.reply_preview.body}</span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {msg.body}
                        </p>
                        <div className="text-[9px] font-mono opacity-70 text-end">
                          {formatDate(msg.created_at)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form onSubmit={handleSend} className="p-3 shrink-0 space-y-2 theme-bg-app/50">
                {replyTo && (
                  <div className="px-3 py-1.5 rounded-xl theme-bg-surface flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate theme-text-secondary">
                      <strong className="theme-accent">
                        {t('replyingTo', 'Replying to {{name}}', { name: replyTo.sender_name })}:
                      </strong>{' '}
                      {replyTo.body}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="p-0.5 border-0 bg-transparent cursor-pointer theme-text-secondary"
                    >
                      <CloseIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={t(
                      'composerPlaceholder',
                      'Write a message... (Enter to send, Shift+Enter for new line)'
                    )}
                    className="flex-1 min-w-0 max-h-28 px-4 py-2.5 rounded-2xl theme-input-surface theme-text-primary text-xs border-0 outline-none resize-none"
                  />
                  <CustomButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    icon={SendIcon}
                    loading={sending}
                    disabled={!draft.trim()}
                    className="!rounded-2xl !py-2.5"
                  >
                    {t('sendBtn', 'Send')}
                  </CustomButton>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </PageContainer>
  );
};

export default CommunicationsHubView;
