import { InvigilationAssignment, ReserveTeacherEntry } from '../types';

function escapeHtml(text?: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Opens a clean print-ready window for either:
 * - "notice": Institutional Notice Board Invigilation Chart
 * - "slips": Individual Teacher Duty Slips (grouped per teacher)
 */
export function openInvigilationPrintWindow(options: {
  mode: 'notice' | 'slips';
  examTitle: string;
  assignments: InvigilationAssignment[];
  reservePool: ReserveTeacherEntry[];
}) {
  const { mode, examTitle, assignments, reservePool } = options;
  const win = window.open('', '_blank', 'width=980,height=720');
  if (!win) return false;

  const baseStyles = `
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .sub { color: #6b7280; font-size: 12px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px; }
    th, td { border: 1px solid #d1d5db; padding: 8px 10px; text-align: left; }
    th { background: #f3f4f6; font-weight: 700; text-transform: uppercase; font-size: 10px; letter-spacing: 0.04em; }
    .slip { border: 1px solid #d1d5db; border-radius: 12px; padding: 16px; margin-bottom: 16px; page-break-inside: avoid; }
    .slip-title { font-weight: 700; font-size: 15px; margin-bottom: 4px; }
    .reserve { font-size: 12px; background: #f9fafb; padding: 12px; border-radius: 8px; }
    @media print { body { padding: 0; } }
  `;

  let bodyHtml = '';
  if (mode === 'notice') {
    const rowsHtml = assignments
      .map(
        (a) => `
          <tr>
            <td>${escapeHtml(a.examDate)}</td>
            <td>${escapeHtml(a.shiftName)}<br/><small>${escapeHtml(a.startTime)} - ${escapeHtml(a.endTime)}</small></td>
            <td>${escapeHtml(a.roomNo)}</td>
            <td>${escapeHtml((a.classes || []).join(', ') || '-')}</td>
            <td>${escapeHtml(a.leadInvigilatorName || 'Unassigned')}${
          a.coInvigilators?.length
            ? `<br/><small>Co: ${escapeHtml(a.coInvigilators.map((c) => c.teacherName).join(', '))}</small>`
            : ''
        }</td>
            <td>${escapeHtml(a.status)}</td>
          </tr>`
      )
      .join('');

    const reserveHtml =
      reservePool.length > 0
        ? `<div class="reserve"><strong>Reserve / Reliever Pool:</strong> ${escapeHtml(
            reservePool.map((r) => r.teacherName).join(', ')
          )}</div>`
        : '';

    bodyHtml = `
      <h1>${escapeHtml(examTitle)} — Invigilation Duty Chart</h1>
      <div class="sub">Generated on ${escapeHtml(new Date().toLocaleDateString())}</div>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Shift & Timing</th>
            <th>Hall / Room</th>
            <th>Classes</th>
            <th>Invigilators</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${reserveHtml}
    `;
  } else {
    const byTeacher = new Map<string, { name: string; duties: InvigilationAssignment[] }>();
    assignments.forEach((a) => {
      if (a.leadInvigilatorId) {
        if (!byTeacher.has(a.leadInvigilatorId)) {
          byTeacher.set(a.leadInvigilatorId, { name: a.leadInvigilatorName, duties: [] });
        }
        byTeacher.get(a.leadInvigilatorId)!.duties.push(a);
      }
      (a.coInvigilators || []).forEach((co) => {
        if (!byTeacher.has(co.teacherId)) {
          byTeacher.set(co.teacherId, { name: co.teacherName, duties: [] });
        }
        byTeacher.get(co.teacherId)!.duties.push(a);
      });
    });

    const slipsHtml = Array.from(byTeacher.values())
      .map(
        (group) => `
          <div class="slip">
            <div class="slip-title">${escapeHtml(group.name)}</div>
            <div class="sub">${escapeHtml(examTitle)} · ${group.duties.length} Assigned Duty Slot(s)</div>
            <table>
              <thead>
                <tr><th>Date</th><th>Shift</th><th>Hall</th><th>Classes</th><th>Role</th></tr>
              </thead>
              <tbody>
                ${group.duties
                  .map(
                    (d) => `
                      <tr>
                        <td>${escapeHtml(d.examDate)}</td>
                        <td>${escapeHtml(d.shiftName)} (${escapeHtml(d.startTime)} - ${escapeHtml(d.endTime)})</td>
                        <td>${escapeHtml(d.roomNo)}</td>
                        <td>${escapeHtml((d.classes || []).join(', ') || '-')}</td>
                        <td>${d.leadInvigilatorName === group.name ? 'Lead' : 'Co-Invigilator'}</td>
                      </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
      )
      .join('');

    bodyHtml = `<h1>${escapeHtml(examTitle)} — Individual Duty Slips</h1>${slipsHtml || '<p>No assigned duties to print.</p>'}`;
  }

  win.document.write(`<!doctype html><html><head><title>${escapeHtml(examTitle)}</title><style>${baseStyles}</style></head><body>${bodyHtml}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
  return true;
}
