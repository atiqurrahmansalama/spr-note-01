import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DrawerContainer } from '@/components/layout';
import CustomButton from '@/components/ui/CustomButton';
import CustomInput from '@/components/ui/custom-input';
import CustomSelect from '@/components/ui/CustomSelect';
import {
  CheckIcon,
  MessageSquareIcon,
  SendIcon,
  ShieldCheckIcon,
  SpinnerIcon,
} from '@/components/ui/Icons';
import { getHelpdeskTicket } from '@/api/helpdesk';
import { useToast } from '@/context/ToastContext';
import {
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  type HelpdeskTicket,
  type HelpdeskTicketMessage,
  type HelpdeskTicketStatus,
} from '../types';
import { TicketPriorityBadge, TicketStatusBadge } from './TicketStatusBadge';
import { useHelpdeskTranslation } from '../locales';

export interface TicketDetailDrawerProps {
  ticketId: string;
  initialTicket?: HelpdeskTicket | null;
  isManager: boolean;
  onTransition: (
    id: string,
    status: HelpdeskTicketStatus,
    resolutionNotes?: string
  ) => Promise<HelpdeskTicket>;
  onReply: (
    ticketId: string,
    message: string,
    isInternalNote?: boolean
  ) => Promise<HelpdeskTicketMessage>;
}

export const TicketDetailDrawer: React.FC<TicketDetailDrawerProps> = ({
  ticketId,
  initialTicket,
  isManager,
  onTransition,
  onReply,
}) => {
  const { t, formatDate } = useHelpdeskTranslation();
  const { showToast } = useToast();

  const [ticket, setTicket] = useState<HelpdeskTicket | null>(initialTicket || null);
  const [loading, setLoading] = useState<boolean>(!initialTicket?.messages);
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sending, setSending] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState(initialTicket?.resolution_notes || '');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getHelpdeskTicket(ticketId);
      setTicket(data);
      setResolutionNotes(data.resolution_notes || '');
    } catch (err: any) {
      showToast(err?.message || 'Failed to load ticket details', 'error');
    } finally {
      setLoading(false);
    }
  }, [ticketId, showToast]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const statusOptions = useMemo(
    () =>
      Object.values(TICKET_STATUSES).map((s) => ({
        value: s.value,
        label: t(s.i18nKey, s.defaultLabel),
      })),
    [t]
  );

  const handleStatusChange = async (nextStatus: string) => {
    if (!ticket || !nextStatus || nextStatus === ticket.status) return;
    setUpdatingStatus(true);
    try {
      const updated = await onTransition(
        ticket.id,
        nextStatus as HelpdeskTicketStatus,
        resolutionNotes
      );
      setTicket(updated);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update status', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!ticket) return;
    setUpdatingStatus(true);
    try {
      const updated = await onTransition(ticket.id, ticket.status, resolutionNotes);
      setTicket(updated);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save resolution notes', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !replyText.trim()) return;
    setSending(true);
    try {
      const msg = await onReply(ticket.id, replyText.trim(), isInternalNote);
      setTicket((prev) =>
        prev
          ? {
              ...prev,
              message_count: (prev.message_count || 0) + 1,
              messages: [...(prev.messages || []), msg],
            }
          : prev
      );
      setReplyText('');
      setIsInternalNote(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to send reply', 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading && !ticket) {
    return (
      <DrawerContainer padding="none">
        <div className="py-16 flex items-center justify-center gap-2 text-xs theme-text-secondary">
          <SpinnerIcon className="w-4 h-4 animate-spin theme-accent" />
          <span>{t('loadingDetails', 'Loading ticket details...')}</span>
        </div>
      </DrawerContainer>
    );
  }

  if (!ticket) return null;

  const categoryCfg = TICKET_CATEGORIES[ticket.category] || TICKET_CATEGORIES.GENERAL;
  const messages = Array.isArray(ticket.messages) ? ticket.messages : [];

  return (
    <DrawerContainer padding="none">
      <div className="@container space-y-5 pt-2 text-start">
        {/* Core Ticket Summary */}
        <section className="p-4 rounded-3xl theme-bg-surface border-0 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-mono font-bold theme-accent">
              {ticket.ticket_number}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {ticket.is_confidential && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-main)]/15 theme-accent">
                  <ShieldCheckIcon className="w-3 h-3" />
                  {t('confidentialBadge', 'Confidential')}
                </span>
              )}
              <TicketPriorityBadge priority={ticket.priority} />
              <TicketStatusBadge status={ticket.status} />
            </div>
          </div>

          <h3 className="text-sm font-bold theme-text-primary leading-snug">
            {ticket.subject}
          </h3>
          <p className="text-xs theme-text-secondary leading-relaxed whitespace-pre-wrap">
            {ticket.description}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] theme-text-secondary">
            <div>
              <span className="opacity-70 block">{t('categoryLabel', 'Category')}</span>
              <span className="font-semibold theme-text-primary">
                {t(categoryCfg.i18nKey, categoryCfg.defaultLabel)}
              </span>
            </div>
            <div>
              <span className="opacity-70 block">{t('createdByLabel', 'Reported by')}</span>
              <span className="font-semibold theme-text-primary">
                {ticket.created_by_name || '—'}
              </span>
            </div>
            <div>
              <span className="opacity-70 block">{t('assigneeLabel', 'Assigned To')}</span>
              <span className="font-semibold theme-text-primary">
                {ticket.assigned_to_name || t('unassigned', 'Unassigned')}
              </span>
            </div>
            <div>
              <span className="opacity-70 block">{t('colUpdated', 'Updated')}</span>
              <span className="font-mono font-semibold theme-text-primary">
                {formatDate(ticket.updated_at)}
              </span>
            </div>
          </div>
        </section>

        {/* Status & Resolution Controls */}
        <section className="space-y-3">
          <CustomSelect
            label={t('statusLabel', 'Status')}
            value={ticket.status}
            onChange={(val: string) => void handleStatusChange(val)}
            options={statusOptions}
            disabled={updatingStatus}
            searchable={false}
          />
          <CustomInput
            label={t('resolutionNotesLabel', 'Resolution Notes')}
            type="textarea"
            rows={2}
            value={resolutionNotes}
            onChange={(val: string) => setResolutionNotes(String(val ?? ''))}
            placeholder={t('resolutionNotesPlaceholder', 'Document the final fix or outcome...')}
          />
          <div className="flex justify-end">
            <CustomButton
              type="button"
              variant="sub"
              size="xs"
              loading={updatingStatus}
              onClick={() => void handleSaveNotes()}
            >
              {t('saveResolution', 'Save Notes')}
            </CustomButton>
          </div>
        </section>

        {/* Conversation Thread */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider theme-text-secondary">
            <MessageSquareIcon className="w-3.5 h-3.5 theme-accent" />
            <span>{t('conversationTitle', 'Conversation Thread')}</span>
          </div>

          {messages.length === 0 ? (
            <div className="p-4 rounded-2xl theme-bg-surface text-xs theme-text-secondary text-center">
              {t('noMessagesYet', 'No replies yet. Add a note or update below.')}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pe-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded-2xl border-0 space-y-1 text-xs ${
                    msg.is_internal_note
                      ? 'bg-amber-500/10'
                      : 'theme-bg-surface shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold theme-text-primary truncate">
                      {msg.sender_name || 'User'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {msg.is_internal_note && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          {t('internalNoteBadge', 'Internal Note')}
                        </span>
                      )}
                      <span className="text-[10px] font-mono theme-text-secondary">
                        {formatDate(msg.created_at)}
                      </span>
                    </div>
                  </div>
                  <p className="theme-text-secondary leading-relaxed whitespace-pre-wrap">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Reply Composer */}
          <form onSubmit={handleSendReply} className="space-y-2.5 pt-1">
            <CustomInput
              type="textarea"
              rows={3}
              value={replyText}
              onChange={(val: string) => setReplyText(String(val ?? ''))}
              placeholder={t('replyPlaceholder', 'Write a reply or progress update...')}
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {isManager ? (
                <button
                  type="button"
                  onClick={() => setIsInternalNote((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border-0 cursor-pointer transition-colors ${
                    isInternalNote
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'theme-bg-surface theme-text-secondary'
                  }`}
                >
                  {isInternalNote && <CheckIcon className="w-3 h-3" />}
                  <span>{t('internalNoteToggle', 'Internal staff note')}</span>
                </button>
              ) : (
                <div />
              )}
              <CustomButton
                type="submit"
                variant="primary"
                size="sm"
                icon={SendIcon}
                loading={sending}
                disabled={!replyText.trim()}
              >
                {t('sendReply', 'Send Reply')}
              </CustomButton>
            </div>
          </form>
        </section>
      </div>
    </DrawerContainer>
  );
};
