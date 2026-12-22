import React, { useMemo } from 'react';
import Modal from '@/components/ui/Modal';
import MetricsGrid, { type MetricItem } from '@/components/ui/MetricsGrid';
import DataTable, { type Column } from '@/components/ui/DataTable';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { InvoiceIcon, BanknotesIcon, PrinterIcon } from '@/components/ui/Icons';
import { useFinanceTranslation } from '../../locales';
import type { StudentInvoice, MoneyReceipt } from '../../types';

interface StudentLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
  invoices: StudentInvoice[];
  receipts: MoneyReceipt[];
  onPrintReceipt?: (receipt: MoneyReceipt) => void;
}

export const StudentLedgerModal: React.FC<StudentLedgerModalProps> = ({
  isOpen,
  onClose,
  studentId,
  studentName,
  invoices,
  receipts,
  onPrintReceipt,
}) => {
  const { t, formatNumber } = useFinanceTranslation();

  const studentInvoices = useMemo(
    () => invoices.filter((i) => i.student === studentId),
    [invoices, studentId]
  );
  const studentReceipts = useMemo(
    () => receipts.filter((r) => r.student === studentId && r.status === 'VALID'),
    [receipts, studentId]
  );

  const totalBilled = studentInvoices.reduce((sum, i) => sum + Number(i.total_payable || 0), 0);
  const totalPaid = studentReceipts.reduce((sum, r) => sum + Number(r.amount_paid || 0), 0);
  const totalDue = Math.max(0, totalBilled - totalPaid);

  const summaryItems: MetricItem[] = [
    {
      id: 'billed',
      label: 'Total Invoiced',
      value: `৳ ${formatNumber(totalBilled)}`,
      icon: InvoiceIcon,
      color: 'indigo',
    },
    {
      id: 'paid',
      label: t('paid', 'Total Paid'),
      value: `৳ ${formatNumber(totalPaid)}`,
      icon: BanknotesIcon,
      color: 'emerald',
    },
    {
      id: 'due',
      label: t('due', 'Remaining Balance'),
      value: `৳ ${formatNumber(totalDue)}`,
      icon: InvoiceIcon,
      color: totalDue > 0 ? 'amber' : 'emerald',
    },
  ];

  const invoiceColumns: Column<StudentInvoice>[] = useMemo(
    () => [
      {
        key: 'invoice_number',
        header: t('invoiceNumber', 'Invoice #'),
        render: (inv) => (
          <div>
            <span className="font-mono font-bold theme-accent block">{inv.invoice_number}</span>
            <span className="text-[10px] theme-text-secondary">{inv.billing_month}</span>
          </div>
        ),
      },
      {
        key: 'due_date',
        header: t('dueDate', 'Due Date'),
        render: (inv) => <span className="text-xs theme-text-secondary">{inv.due_date}</span>,
      },
      {
        key: 'total_payable',
        header: t('amount', 'Payable'),
        align: 'right',
        render: (inv) => (
          <span className="font-mono font-semibold theme-text-primary">
            ৳ {formatNumber(Number(inv.total_payable || 0))}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('status', 'Status'),
        align: 'center',
        render: (inv) => (
          <span className="text-[11px] font-semibold theme-text-secondary">{inv.status}</span>
        ),
      },
    ],
    [t, formatNumber]
  );

  const receiptColumns: Column<MoneyReceipt>[] = useMemo(
    () => [
      {
        key: 'receipt_number',
        header: t('receiptNumber', 'Receipt #'),
        render: (rec) => (
          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
            {rec.receipt_number}
          </span>
        ),
      },
      {
        key: 'payment_date',
        header: t('voucherDate', 'Date & Method'),
        render: (rec) => (
          <span className="text-xs theme-text-secondary">
            {rec.payment_date} • {rec.payment_method}
          </span>
        ),
      },
      {
        key: 'amount_paid',
        header: t('paid', 'Paid'),
        align: 'right',
        render: (rec) => (
          <span className="font-mono font-bold theme-text-primary">
            ৳ {formatNumber(Number(rec.amount_paid || 0))}
          </span>
        ),
      },
      ...(onPrintReceipt
        ? [
            {
              key: 'action',
              header: t('action', 'Action'),
              align: 'right' as const,
              render: (rec: MoneyReceipt) => (
                <CustomButton
                  size="xs"
                  variant="sub"
                  icon={PrinterIcon}
                  onClick={() => onPrintReceipt(rec)}
                >
                  {t('printReceipt', 'Print')}
                </CustomButton>
              ),
            },
          ]
        : []),
    ],
    [t, formatNumber, onPrintReceipt]
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${studentName} — ${t('studentLedger', 'Student Ledger')}`}
      subtitle="Account billing history, payments, and running balance"
      icon={InvoiceIcon}
      size="3xl"
      footer={
        <div className="flex justify-end">
          <CustomButton variant="sub" onClick={onClose}>
            Close
          </CustomButton>
        </div>
      }
    >
      <div className="@container space-y-5">
        <MetricsGrid
          items={summaryItems}
          variant="kpi"
          cols={3}
          className="grid-cols-1 @[480px]:grid-cols-3 gap-3"
        />

        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('invoices', 'Issued Invoices')}
          </h4>
          {studentInvoices.length === 0 ? (
            <EmptyState
              icon={InvoiceIcon}
              title={t('noRecordsFound', 'No invoices recorded')}
              description="No invoices have been generated for this student yet."
            />
          ) : (
            <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
              <DataTable data={studentInvoices} columns={invoiceColumns} rowKey="id" />
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
            {t('receipts', 'Payment Receipts')}
          </h4>
          {studentReceipts.length === 0 ? (
            <EmptyState
              icon={BanknotesIcon}
              title={t('noRecordsFound', 'No valid receipts recorded')}
              description="Payment receipts will appear once payments are collected."
            />
          ) : (
            <div className="rounded-2xl theme-bg-app p-2 overflow-hidden">
              <DataTable data={studentReceipts} columns={receiptColumns} rowKey="id" />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
