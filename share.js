// Getting things out of the app: calendar file, backup file and plain text.
import { toDate, now, dayToInput, dayOf } from './core.js';

const two = (n) => String(n).padStart(2, '0');
function stamp(t) {
  const d = toDate(t);
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
}
const safe = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/** Calendar lines may be at most 75 bytes, continued with a leading space. */
function fold(line) {
  const out = [];
  let part = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 73) {
      out.push(part);
      part = ' ';
      size = 1;
    }
    part += ch;
    size += n;
  }
  return [...out, part].join('\r\n');
}

/** Minutes of warning before each kind of block. */
const ALERT = { workout: 30, walk: 15, sleep: 30, nap: 10, meal: 0, grocery: 30, prep: 15 };

export function calendarText(blocks, title, detail) {
  const utc = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const events = blocks.filter((b) => b.kind in ALERT).flatMap((b) => [
    'BEGIN:VEVENT',
    `UID:${b.id}@shiftfit`,
    `DTSTAMP:${utc}`,
    `DTSTART:${stamp(b.start)}`,
    `DTEND:${stamp(b.end)}`,
    `SUMMARY:${safe(title(b))}`,
    `DESCRIPTION:${safe(detail(b))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${safe(title(b))}`,
    `TRIGGER:-PT${ALERT[b.kind]}M`,
    'END:VALARM',
    'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ShiftFit//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

async function send(file, done) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return done;
    } catch (e) {
      if (e.name === 'AbortError') return 'Canceled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'Saved to your downloads';
}

export const shareCalendar = (blocks, title, detail) =>
  send(new File([calendarText(blocks, title, detail)], 'shiftfit.ics', { type: 'text/calendar' }), 'Sent');

export const shareBackup = (state) =>
  send(new File([JSON.stringify(state)], `shiftfit-${dayToInput(dayOf(now()))}.json`, { type: 'application/json' }), 'Backup saved');

export async function readBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    return data?.v === 1 && data.me && data.rotation ? data : null;
  } catch {
    return null;
  }
}

export async function shareText(title, text) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'Shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'Canceled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'List copied';
  } catch {
    return "Couldn't copy the list";
  }
}
