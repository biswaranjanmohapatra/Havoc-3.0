'use client';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { addDays, dayKey, diffDays, zonedToIso } from '@/lib/domain/dates';

/**
 * All user-facing dates are shown in the user's profile time zone with a fixed locale, so server and
 * client render identical text (no hydration mismatch) and "today" means the same thing everywhere.
 */
const TzContext = createContext('UTC');
const LOCALE = 'en-US';

export function TimeZoneProvider({ timeZone, children }: { timeZone: string; children: ReactNode }) {
  return <TzContext.Provider value={timeZone}>{children}</TzContext.Provider>;
}

export function makeFmt(timeZone: string) {
  const f = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone });
  const dateF = f({ weekday: 'short', day: 'numeric', month: 'short' });
  const timeF = f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const dateTimeF = f({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const partsF = f({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return {
    timeZone,
    date: (iso: string | Date) => dateF.format(new Date(iso)),
    time: (iso: string | Date) => timeF.format(new Date(iso)),
    dateTime: (iso: string | Date) => dateTimeF.format(new Date(iso)),
    /** 'YYYY-MM-DD' for an instant, in the user's zone. */
    dayKey: (iso: string | Date) => dayKey(new Date(iso), timeZone),
    today: () => dayKey(new Date(), timeZone),
    relativeDays(iso: string) {
      const diff = diffDays(dayKey(new Date(iso), timeZone), dayKey(new Date(), timeZone));
      if (diff === 0) return 'Today';
      if (diff === 1) return 'Tomorrow';
      if (diff === -1) return 'Yesterday';
      return diff < 0 ? `${-diff} days ago` : `In ${diff} days`;
    },
    /** ISO → value for <input type="datetime-local">, in the user's zone. */
    toInput(iso: string | null | undefined) {
      if (!iso) return '';
      const p = Object.fromEntries(partsF.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
    },
    /** <input type="datetime-local"> value → ISO, interpreting it in the user's zone. */
    fromInput(value: string) {
      const [day, hm] = value.split('T') as [string, string];
      const [h, m] = (hm ?? '00:00').split(':').map(Number) as [number, number];
      return zonedToIso(day, h * 60 + m, timeZone);
    },
    /** Day key + 'HH:MM' → ISO in the user's zone. */
    at(day: string, hhmm: string) {
      const [h, m] = hhmm.split(':').map(Number) as [number, number];
      return zonedToIso(day, h * 60 + m, timeZone);
    },
    plusDays: (n: number) => addDays(dayKey(new Date(), timeZone), n),
  };
}

export type Fmt = ReturnType<typeof makeFmt>;

export function useFmt(): Fmt {
  const tz = useContext(TzContext);
  return useMemo(() => makeFmt(tz), [tz]);
}

/** Formats a 'YYYY-MM-DD' day key (a calendar date, no time zone involved). */
export function formatDayKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`));
}
