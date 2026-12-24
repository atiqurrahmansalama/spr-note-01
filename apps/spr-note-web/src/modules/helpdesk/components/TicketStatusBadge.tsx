import React from 'react';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type HelpdeskTicketPriority,
  type HelpdeskTicketStatus,
} from '../types';
import { useHelpdeskTranslation } from '../locales';

export const TicketStatusBadge: React.FC<{ status: HelpdeskTicketStatus }> = ({ status }) => {
  const { t } = useHelpdeskTranslation();
  const cfg = TICKET_STATUSES[status] || TICKET_STATUSES.OPEN;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 whitespace-nowrap ${cfg.badgeClass}`}
    >
      {t(cfg.i18nKey, cfg.defaultLabel)}
    </span>
  );
};

export const TicketPriorityBadge: React.FC<{ priority: HelpdeskTicketPriority }> = ({ priority }) => {
  const { t } = useHelpdeskTranslation();
  const cfg = TICKET_PRIORITIES[priority] || TICKET_PRIORITIES.MEDIUM;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 whitespace-nowrap ${cfg.badgeClass}`}
    >
      {t(cfg.i18nKey, cfg.defaultLabel)}
    </span>
  );
};
