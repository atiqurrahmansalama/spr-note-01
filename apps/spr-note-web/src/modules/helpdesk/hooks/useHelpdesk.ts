import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createHelpdeskTicket,
  deleteHelpdeskTicket,
  getHelpdeskAssignees,
  getHelpdeskSummary,
  getHelpdeskTickets,
  postTicketMessage,
  transitionHelpdeskTicket,
  updateHelpdeskTicket,
} from '@/api/helpdesk';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useGlobalPageSearch } from '@/hooks/useGlobalPageSearch';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import { auth as authStore } from '@/utils/localStore';
import { isUserAcademyAdmin, isUserSuperAdmin } from '@/utils/roleUtils';
import { useHelpdeskTranslation } from '../locales';
import type {
  HelpdeskAssignee,
  HelpdeskSummary,
  HelpdeskTicket,
  HelpdeskTicketFormPayload,
  HelpdeskTicketStatus,
} from '../types';

const DEFAULT_SUMMARY: HelpdeskSummary = {
  total_count: 0,
  open_count: 0,
  in_progress_count: 0,
  waiting_count: 0,
  resolved_count: 0,
  closed_count: 0,
  urgent_count: 0,
};

export function useHelpdesk() {
  const { activeTenantId } = useTenant();
  const { showToast } = useToast();
  const { t } = useHelpdeskTranslation();
  const [globalQuery, setGlobalQuery] = useGlobalPageSearch();

  const [tickets, setTickets] = useState<HelpdeskTicket[]>([]);
  const [summary, setSummary] = useState<HelpdeskSummary>(DEFAULT_SUMMARY);
  const [assignees, setAssignees] = useState<HelpdeskAssignee[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');

  const isManager = useMemo(() => {
    const user = authStore.getUser();
    if (!user) return false;
    return isUserSuperAdmin(user) || isUserAcademyAdmin(user);
  }, [activeTenantId]);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, summaryRes] = await Promise.allSettled([
        getHelpdeskTickets({
          status: statusFilter,
          category: categoryFilter,
          priority: priorityFilter,
          search: globalQuery,
        }),
        getHelpdeskSummary(),
      ]);
      if (listRes.status === 'fulfilled') setTickets(listRes.value);
      if (summaryRes.status === 'fulfilled' && summaryRes.value) setSummary(summaryRes.value);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load helpdesk tickets', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, priorityFilter, globalQuery, activeTenantId, showToast]);

  const loadAssignees = useCallback(async () => {
    try {
      const list = await getHelpdeskAssignees();
      setAssignees(Array.isArray(list) ? list : []);
    } catch {
      setAssignees([]);
    }
  }, [activeTenantId]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    void loadAssignees();
  }, [loadAssignees]);

  useGlobalRefreshListener(() => {
    void loadTickets();
  });

  const handleSaveTicket = useCallback(
    async (payload: HelpdeskTicketFormPayload, existingId?: string) => {
      if (existingId) {
        await updateHelpdeskTicket(existingId, payload);
        showToast(t('updateSuccess', 'Support ticket updated successfully.'), 'success');
      } else {
        await createHelpdeskTicket(payload);
        showToast(t('createSuccess', 'Support ticket created successfully.'), 'success');
      }
      await loadTickets();
    },
    [loadTickets, showToast, t]
  );

  const handleTransition = useCallback(
    async (id: string, status: HelpdeskTicketStatus, resolutionNotes?: string) => {
      const updated = await transitionHelpdeskTicket(id, status, resolutionNotes);
      showToast(t('updateSuccess', 'Support ticket updated successfully.'), 'success');
      await loadTickets();
      return updated;
    },
    [loadTickets, showToast, t]
  );

  const handleReply = useCallback(
    async (ticketId: string, message: string, isInternalNote = false) => {
      const created = await postTicketMessage(ticketId, message, isInternalNote);
      showToast(t('replySuccess', 'Reply sent.'), 'success');
      await loadTickets();
      return created;
    },
    [loadTickets, showToast, t]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteHelpdeskTicket(id);
      showToast(t('deleteSuccess', 'Support ticket deleted.'), 'success');
      await loadTickets();
    },
    [loadTickets, showToast, t]
  );

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    Boolean(globalQuery.trim());

  const activeFilterCount =
    (statusFilter !== 'ALL' ? 1 : 0) +
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (priorityFilter !== 'ALL' ? 1 : 0) +
    (globalQuery.trim() ? 1 : 0);

  const resetFilters = useCallback(() => {
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setPriorityFilter('ALL');
    setGlobalQuery('');
  }, [setGlobalQuery]);

  return {
    tickets,
    summary,
    assignees,
    loading,
    isManager,
    globalQuery,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    priorityFilter,
    setPriorityFilter,
    hasActiveFilters,
    activeFilterCount,
    resetFilters,
    loadTickets,
    handleSaveTicket,
    handleTransition,
    handleReply,
    handleDelete,
  };
}
