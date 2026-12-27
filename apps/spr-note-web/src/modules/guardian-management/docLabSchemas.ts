/**
 * Guardian Management — Self-Registered DocLab Document Schemas
 */

import { registerDocLabScope } from '@/components/print/docLabRegistry';
import type { GuardianCredentialResetPayload } from './types';

export const GUARDIAN_CREDENTIAL_SLIP_SCOPE_ID = 'guardian_credential_slip';

const GUARDIAN_CREDENTIAL_STARTER_HTML = `
<div style="font-family: inherit; color: #0f172a; line-height: 1.6;">
  <div style="text-align: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px;">
    <h2 style="margin: 0; font-size: 18px; font-weight: 700;">{{institution_name}}</h2>
    <p style="margin: 4px 0 0; font-size: 12px; color: #475569;">Guardian Portal Login Credentials Slip</p>
  </div>
  <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 18px;">
    <tbody>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; width: 35%; background: #f8fafc;">Guardian Name</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1;">{{guardian_name}}</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Guardian Code</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1;">{{guardian_code}}</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Login ID (Email / Phone)</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700;">{{login_id}}</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Phone Number</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1;">{{phone_number}}</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Temporary Password</td>
        <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 700; letter-spacing: 1px;">{{new_password}}</td>
      </tr>
    </tbody>
  </table>
  <p style="font-size: 11px; color: #64748b; margin: 0;">Please change your password after signing in for the first time. Issued: {{issue_date}}</p>
</div>
`.trim();

let registered = false;

export function registerGuardianDocLabScopes(): void {
  if (registered) return;
  registered = true;

  registerDocLabScope({
    id: GUARDIAN_CREDENTIAL_SLIP_SCOPE_ID,
    name: 'Guardian Credential Slip',
    category: 'Guardians',
    description: 'Editable guardian portal login credential slip with ID, phone, and temporary password.',
    recommendedPaperSize: 'A4',
    recommendedOrientation: 'PORTRAIT',
    requiredKeys: ['guardian_name', 'guardian_code', 'login_id', 'new_password'],
    recommendedKeys: ['phone_number', 'email', 'institution_name', 'issue_date'],
    defaultKeys: [
      'institution_name',
      'guardian_name',
      'guardian_code',
      'login_id',
      'phone_number',
      'email',
      'new_password',
      'issue_date',
    ],
    tokens: [
      { key: 'guardian_name', label: 'Guardian Name', category: 'guardian', example: 'Mohammad Ali' },
      { key: 'guardian_code', label: 'Guardian Code', category: 'guardian', example: 'GRD-2026-014' },
      { key: 'login_id', label: 'Login ID', category: 'guardian', example: '+8801712345678' },
      { key: 'phone_number', label: 'Phone Number', category: 'guardian', example: '+8801712345678' },
      { key: 'email', label: 'Email', category: 'guardian', example: 'guardian@example.com' },
      { key: 'new_password', label: 'Temporary Password', category: 'guardian', example: 'Tmp#4928' },
      { key: 'institution_name', label: 'Institution Name', category: 'general', example: 'Academy Name' },
      { key: 'issue_date', label: 'Issue Date', category: 'general', example: '27/12/2026' },
    ],
    starterTemplateHtml: GUARDIAN_CREDENTIAL_STARTER_HTML,
  });
}

export function mapGuardianCredentialsToDocLabRecord(
  credentials: GuardianCredentialResetPayload,
  institutionName?: string
): Record<string, string> {
  return {
    institution_name: institutionName || 'Academy',
    guardian_name: String(credentials.name || ''),
    guardian_code: String(credentials.guardian_code || ''),
    login_id: String(credentials.login_id || ''),
    phone_number: String(credentials.phone_number || ''),
    email: String(credentials.email || ''),
    new_password: String(credentials.new_password || ''),
    issue_date: new Date().toLocaleDateString('en-GB'),
  };
}
