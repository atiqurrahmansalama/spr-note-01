/**
 * Student Admission — Self-Registered DocLab Document Schemas
 */

import { registerDocLabScope } from '@/components/print/docLabRegistry';

export const ADMISSION_SLIP_SCOPE_ID = 'student_admission_slip';

const ADMISSION_SLIP_STARTER_HTML = `
<div style="font-family: inherit; color: #0f172a; line-height: 1.55;">
  <div style="text-align: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
    <h2 style="margin: 0; font-size: 18px; font-weight: 700;">{{institution_name}}</h2>
    <p style="margin: 2px 0 0; font-size: 11px; color: #475569;">{{institution_address}} {{institution_phone}}</p>
    <p style="margin: 6px 0 0; font-size: 12px; font-weight: 700; text-transform: uppercase;">Official Admission Confirmation Slip</p>
  </div>
  <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 18px;">
    <tbody>
      <tr>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; width: 25%; background: #f8fafc;">Student Name</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; width: 25%;">{{student_name}}</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; width: 25%; background: #f8fafc;">Student ID</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; width: 25%; font-weight: 700;">{{student_id}}</td>
      </tr>
      <tr>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Class &amp; Section</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1;">{{class_section}}</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Department</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1;">{{department_name}}</td>
      </tr>
      <tr>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Guardian Name</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1;">{{guardian_name}}</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Guardian Phone</td>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1;">{{guardian_phone}}</td>
      </tr>
      <tr>
        <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 700; background: #f8fafc;">Address</td>
        <td colspan="3" style="padding: 7px 10px; border: 1px solid #cbd5e1;">{{address}}</td>
      </tr>
    </tbody>
  </table>
  <table style="width: 100%; margin-top: 34px; font-size: 11px; text-align: center;">
    <tbody>
      <tr>
        <td style="width: 33%; border-top: 1px solid #64748b; padding-top: 4px;">Admission Officer</td>
        <td style="width: 33%; border-top: 1px solid #64748b; padding-top: 4px;">Guardian Signature</td>
        <td style="width: 33%; border-top: 1px solid #64748b; padding-top: 4px;">Principal / Muhtamim</td>
      </tr>
    </tbody>
  </table>
</div>
`.trim();

let registered = false;

export function registerAdmissionDocLabScopes(): void {
  if (registered) return;
  registered = true;

  registerDocLabScope({
    id: ADMISSION_SLIP_SCOPE_ID,
    name: 'Official Admission Slip',
    category: 'Admissions',
    description: 'Editable student admission confirmation slip with ID, class, guardian details, and signatures.',
    recommendedPaperSize: 'A4',
    recommendedOrientation: 'PORTRAIT',
    requiredKeys: ['student_name', 'student_id', 'class_section', 'guardian_name', 'guardian_phone'],
    recommendedKeys: ['department_name', 'address', 'institution_name', 'institution_address', 'institution_phone', 'issue_date'],
    defaultKeys: [
      'institution_name',
      'institution_address',
      'institution_phone',
      'student_name',
      'student_id',
      'class_section',
      'department_name',
      'guardian_name',
      'guardian_phone',
      'address',
      'issue_date',
    ],
    tokens: [
      { key: 'student_name', label: 'Student Name', category: 'student', example: 'Abdullah Al Mamun' },
      { key: 'student_id', label: 'Student ID', category: 'student', example: 'STD-2026-0042' },
      { key: 'class_section', label: 'Class & Section', category: 'academic', example: 'Hifz (Section A)' },
      { key: 'department_name', label: 'Department', category: 'academic', example: 'Tahfiz' },
      { key: 'guardian_name', label: 'Guardian Name', category: 'guardian', example: 'Mohammad Ali' },
      { key: 'guardian_phone', label: 'Guardian Phone', category: 'guardian', example: '+8801712345678' },
      { key: 'address', label: 'Address', category: 'student', example: 'Dhaka, Bangladesh' },
      { key: 'institution_name', label: 'Institution Name', category: 'general', example: 'Academy Name' },
      { key: 'institution_address', label: 'Institution Address', category: 'general', example: 'Campus Road' },
      { key: 'institution_phone', label: 'Institution Phone', category: 'general', example: '+880...' },
      { key: 'issue_date', label: 'Issue Date', category: 'general', example: '27/12/2026' },
    ],
    starterTemplateHtml: ADMISSION_SLIP_STARTER_HTML,
  });
}
