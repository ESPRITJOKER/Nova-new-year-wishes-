/**
 * Generates and downloads an .ics calendar event for Midnight 2027 (Africa/Douala WAT = UTC+1)
 * Event start: 2026-12-31T23:00:00Z (2027-01-01T00:00:00+01:00)
 */
export function downloadMidnightICS(lang = 'fr', name = '') {
  const cleanName = (name || '').trim();
  const summary =
    lang === 'fr'
      ? `🥂 Minuit 2027 — Vœu personnalisé${cleanName ? ` (${cleanName})` : ''}`
      : `🥂 Midnight 2027 — Personalized Wish${cleanName ? ` (${cleanName})` : ''}`;

  const desc =
    lang === 'fr'
      ? 'Il est minuit à Douala (WAT) ! Ouvre ton lien Vœux 2027 — Nuit Dorée pour révéler ton message.'
      : 'It is midnight in Douala (WAT)! Open your Wishes 2027 — Golden Night link to reveal your message.';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Voeux 2027 Nuit Doree//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:voeux-2027-douala-wat@nuit-doree.local',
    'DTSTAMP:20261231T120000Z',
    'DTSTART:20261231T230000Z',
    'DTEND:20261231T233000Z',
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'voeux-2027-minuit-wat.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
