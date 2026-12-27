/**
 * Finance Module — Self-Registered DocLab Document Schemas
 * ---------------------------------------------------------
 * Registers editable Finance print scopes (starting with Staff Payslip)
 * into the universal DocLab registry so templates remain fully editable
 * without any hardcoded print layouts.
 */

import { registerDocLabScope } from '@/components/print/docLabRegistry';
import type { StaffPayslip } from './types';

export const STAFF_PAYSLIP_SCOPE_ID = 'finance_staff_payslip';
export const FINANCE_LEDGER_REPORT_SCOPE_ID = 'finance_ledger_report';

const FINANCE_LEDGER_STARTER_HTML = `
<div style="font-family: inherit; color: #0f172a; line-height: 1.5;">
  <div style="text-align: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
    <h2 style="margin: 0; font-size: 18px; font-weight: 700;">{{institution_name}}</h2>
    <p style="margin: 4px 0 0; font-size: 14px; font-weight: 700;">{{report_title}}</p>
    <p style="margin: 2px 0 0; font-size: 11px; color: #475569;">Period: {{report_period}} • Generated: {{issue_date}}</p>
  </div>
  <div style="margin-bottom: 14px; font-size: 12px;">{{summary_block}}</div>
  <div style="font-size: 11.5px;">{{table_html}}</div>
  <table style="width: 100%; margin-top: 32px; font-size: 11px; text-align: center;">
    <tbody>
      <tr>
        <td style="width: 33%; border-top: 1px solid #64748b; padding-top: 4px;">Prepared By</td>
        <td style="width: 33%; border-top: 1px solid #64748b; padding-top: 4px;">Accountant</td>
        <td style="width: 33%; border-top: 1px solid #64748b; padding-top: 4px;">Authorized Officer</td>
      </tr>
    </tbody>
  </table>
</div>
`.trim();

const STAFF_PAYSLIP_STARTER_HTML = `
<div style="font-family: inherit; color: #0f172a; line-height: 1.55;">
  <div style="text-align: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px;">
    <h2 style="margin: 0; font-size: 18px; font-weight: 700;">{{institution_name}}</h2>
    <p style="margin: 2px 0 0; font-size: 12px; color: #475569;">Monthly Salary Pay Slip — {{payslip_number}}</p>
  </div>
  <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
    <tbody>
      <tr>
        <td style="padding: 6px 8px; font-weight: 700; width: 22%;">Employee</td>
        <td style="padding: 6px 8px; width: 28%;">{{staff_name}}</td>
        <td style="padding: 6px 8px; font-weight: 700; width: 22%;">Employee ID</td>
        <td style="padding: 6px 8px; width: 28%;">{{staff_employee_id}}</td>
      </tr>
      <tr>
        <td style="padding: 6px 8px; font-weight: 700;">Designation</td>
        <td style="padding: 6px 8px;">{{designation}}</td>
        <td style="padding: 6px 8px; font-weight: 700;">Department</td>
        <td style="padding: 6px 8px;">{{department_name}}</td>
      </tr>
    </tbody>
  </table>
  <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
    <thead>
      <tr style="background: #f1f5f9;">
        <th style="padding: 8px; border: 1px solid #cbd5e1; text-align: left;">Earnings</th>
        <th style="padding: 8px; border: 1px solid #cbd5e1; text-align: right;">Amount</th>
        <th style="padding: 8px; border: 1px solid #cbd5e1; text-align: left;">Deductions</th>
        <th style="padding: 8px; border: 1px solid #cbd5e1; text-align: right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="padding: 8px; border: 1px solid #cbd5e1;">Base Salary</td>
        <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right;">{{base_salary}}</td>
        <td style="padding: 8px; border: 1px solid #cbd5e1;">Advance Deduction</td>
        <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right;">{{advance_deduction}}</td>
      </tr>
      <tr>
        <td style="padding: 8px; border: 1px solid #cbd5e1;">Allowances</td>
        <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right;">{{total_allowances}}</td>
        <td style="padding: 8px; border: 1px solid #cbd5e1;">Other Deductions</td>
        <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: right;">{{other_deductions}}</td>
      </tr>
    </tbody>
  </table>
  <div style="background: #f8fafc; padding: 10px 12px; border-radius: 6px; font-size: 14px; font-weight: 700; display: flex; justify-content: space-between; margin-bottom: 16px;">
    <span>Net Payable</span>
    <span>{{net_payable}}</span>
  </div>
  <p style="font-size: 10px; color: #64748b; margin: 0;">Verification Token: {{security_hash}} • Issued: {{issue_date}}</p>
</div>
`.trim();

let registered = false;

export function registerFinanceDocLabScopes(): void {
  if (registered) return;
  registered = true;

  registerDocLabScope({
    id: STAFF_PAYSLIP_SCOPE_ID,
    name: 'Staff Monthly Pay Slip',
    category: 'Financial',
    description: 'Editable monthly salary statement with earnings, deductions, net payable, and verification token.',
    recommendedPaperSize: 'A4',
    recommendedOrientation: 'PORTRAIT',
    requiredKeys: [
      'payslip_number',
      'staff_name',
      'staff_employee_id',
      'base_salary',
      'total_allowances',
      'advance_deduction',
      'other_deductions',
      'net_payable',
    ],
    recommendedKeys: ['designation', 'department_name', 'institution_name', 'security_hash', 'issue_date'],
    defaultKeys: [
      'institution_name',
      'payslip_number',
      'staff_name',
      'staff_employee_id',
      'designation',
      'department_name',
      'base_salary',
      'total_allowances',
      'advance_deduction',
      'other_deductions',
      'net_payable',
      'security_hash',
      'issue_date',
    ],
    tokens: [
      { key: 'payslip_number', label: 'Payslip Number', category: 'finance', example: 'PS-2026-001' },
      { key: 'staff_name', label: 'Employee Name', category: 'staff', example: 'Md. Abdul Karim' },
      { key: 'staff_employee_id', label: 'Employee ID', category: 'staff', example: 'EMP-104' },
      { key: 'designation', label: 'Designation', category: 'staff', example: 'Senior Teacher' },
      { key: 'department_name', label: 'Department', category: 'academic', example: 'Hifzul Quran' },
      { key: 'base_salary', label: 'Base Salary', category: 'finance', example: '25000' },
      { key: 'total_allowances', label: 'Total Allowances', category: 'finance', example: '3500' },
      { key: 'advance_deduction', label: 'Advance Deduction', category: 'finance', example: '2000' },
      { key: 'other_deductions', label: 'Other Deductions', category: 'finance', example: '500' },
      { key: 'net_payable', label: 'Net Payable', category: 'finance', example: '26000' },
      { key: 'security_hash', label: 'Verification Hash', category: 'general', example: 'SHA256-9F8A...' },
      { key: 'institution_name', label: 'Institution Name', category: 'general', example: 'Academy Name' },
      { key: 'issue_date', label: 'Issue Date', category: 'general', example: '27/12/2026' },
    ],
    starterTemplateHtml: STAFF_PAYSLIP_STARTER_HTML,
  });

  registerDocLabScope({
    id: FINANCE_LEDGER_REPORT_SCOPE_ID,
    name: 'Finance Ledger & Statement Report',
    category: 'Financial',
    description: 'Editable template for Balance Sheet, Cash Flow, Day Book, Income & Expense, and Trial Balance reports.',
    recommendedPaperSize: 'A4',
    recommendedOrientation: 'PORTRAIT',
    requiredKeys: ['report_title', 'report_period', 'table_html'],
    recommendedKeys: ['institution_name', 'summary_block', 'issue_date'],
    defaultKeys: [
      'institution_name',
      'report_title',
      'report_period',
      'summary_block',
      'table_html',
      'issue_date',
    ],
    tokens: [
      { key: 'institution_name', label: 'Institution Name', category: 'general', example: 'Academy Name' },
      { key: 'report_title', label: 'Report Title', category: 'finance', example: 'Balance Sheet' },
      { key: 'report_period', label: 'Report Period', category: 'finance', example: '2026-01-01 to 2026-12-31' },
      { key: 'summary_block', label: 'Summary KPIs', category: 'finance', example: 'Total Assets: 500,000' },
      { key: 'table_html', label: 'Report Table', category: 'finance', example: 'Account rows...' },
      { key: 'issue_date', label: 'Issue Date', category: 'general', example: '27/12/2026' },
    ],
    starterTemplateHtml: FINANCE_LEDGER_STARTER_HTML,
  });
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildFinanceReportTableHtml(
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const thead = `<thead><tr style="background:#f1f5f9;">${headers
    .map(
      (h, idx) =>
        `<th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:${
          idx === headers.length - 1 ? 'right' : 'left'
        };">${escapeHtml(h)}</th>`
    )
    .join('')}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map(
      (r) =>
        `<tr>${r
          .map(
            (cell, idx) =>
              `<td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:${
                idx === r.length - 1 ? 'right' : 'left'
              };">${escapeHtml(cell)}</td>`
          )
          .join('')}</tr>`
    )
    .join('')}</tbody>`;
  return `<table style="width:100%;border-collapse:collapse;">${thead}${tbody}</table>`;
}

export function buildFinanceReportDocLabRecord(params: {
  title: string;
  period?: string;
  institutionName?: string;
  summaryItems?: Array<{ label: string; value: string | number }>;
  headers: string[];
  rows: Array<Array<string | number>>;
}): Record<string, string> {
  const summaryHtml = (params.summaryItems || [])
    .map(
      (item) =>
        `<span style="display:inline-block;margin-right:16px;"><strong>${escapeHtml(
          item.label
        )}:</strong> ${escapeHtml(item.value)}</span>`
    )
    .join('');

  return {
    institution_name: params.institutionName || 'Academy',
    report_title: params.title,
    report_period: params.period || 'All Time',
    summary_block: summaryHtml || '—',
    table_html: buildFinanceReportTableHtml(params.headers, params.rows),
    issue_date: new Date().toLocaleDateString('en-GB'),
  };
}

export function mapStaffPayslipToDocLabRecord(
  payslip: StaffPayslip,
  institutionName?: string
): Record<string, string> {
  const otherDeductions = Math.max(
    0,
    Number(payslip.total_deductions || 0) - Number(payslip.advance_deduction || 0)
  );
  return {
    institution_name: institutionName || 'Academy',
    payslip_number: String(payslip.payslip_number || ''),
    staff_name: String(payslip.staff_name || 'Staff Member'),
    staff_employee_id: String(payslip.staff_employee_id || ''),
    designation: String(payslip.designation || 'Faculty'),
    department_name: String(payslip.department_name || 'Academic'),
    base_salary: String(Number(payslip.base_salary || 0)),
    total_allowances: String(Number(payslip.total_allowances || 0)),
    advance_deduction: String(Number(payslip.advance_deduction || 0)),
    other_deductions: String(otherDeductions),
    net_payable: String(Number(payslip.net_payable || 0)),
    security_hash: String(payslip.security_hash || payslip.qr_verification_token || ''),
    issue_date: new Date().toLocaleDateString('en-GB'),
  };
}
