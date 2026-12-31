function escapeICS(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Generates and downloads an .ics calendar event for Midnight 2027 (Africa/Douala WAT = UTC+1)
 * Event start: 2026-12-31T23:00:00Z (2027-01-01T00:00:00+01:00)
 * Alarms: 23:55 Douala heads-up (TRIGGER:-PT5M) AND 00:00 sharp (TRIGGER:PT0S).
 * Includes a tap-to-open URL (with ?name= when known) leading straight to the letter.
 */
export function downloadMidnightICS(lang = 'fr', name = '', appUrl = '') {
  const cleanName = (name || '').trim();
  const fallbackOrigin = typeof window !== 'undefined' ? (window.location?.origin || '') : '';
  const resolvedUrl = String(appUrl || fallbackOrigin || '').trim();
  const summary =
    lang === 'fr'
      ? `🥂 La lettre de Nova s’ouvre à minuit${cleanName ? ` (${cleanName})` : ''}`
      : `🥂 Nova’s letter unlocks at midnight${cleanName ? ` (${cleanName})` : ''}`;

  const descBase =
    lang === 'fr'
      ? 'Il est minuit à Douala (WAT) ! Ouvre ton lien Les vœux de Nova pour lire le message que Nova t’a écrit.'
      : 'It is midnight in Douala (WAT)! Open your Nova’s Wishes link to read the message Nova wrote for you.';
  const desc = resolvedUrl ? `${descBase}\n\n${resolvedUrl}` : descBase;

  const uid = `nova-voeux-2027-${Date.now()}@nova-wishes.local`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nova Wishes 2027//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeICS(uid)}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    'DTSTART:20261231T230000Z',
    'DTEND:20261231T233000Z',
    `SUMMARY:${escapeICS(summary)}`,
    `DESCRIPTION:${escapeICS(desc)}`,
  ];
  if (resolvedUrl) lines.push(`URL:${resolvedUrl}`);
  lines.push(
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS(summary)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS(summary)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  );

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lettre-de-nova-2027.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
