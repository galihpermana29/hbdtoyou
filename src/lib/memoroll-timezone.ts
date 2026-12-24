/**
 * The clock a MemoRoll event keeps: the time zone of the place it happens.
 *
 * A creator types the opening and the Reveal as wall-clock times - "19:00 on
 * the 12th" - and means the clock on the wall at the venue. Until 2026-12-24
 * every one of those times was read as WIB, so a wedding in Sydney typed at
 * 19:00 opened at 23:00 local. The zone now travels with the event, in its
 * record (memoroll-record.ts), and everything that turns a wall-clock time
 * into a moment, or a moment back into words, goes through here.
 *
 * A roll made before the zone was stored has none, and was made in WIB: it
 * keeps reading as Asia/Jakarta, so nothing already published moves.
 *
 * Guests are the exception and stay on their own phone's clock (see
 * locked-popup.tsx): they are standing at the event, so their phone's time
 * is the time on the wall.
 */

/** The zone every roll made before the zone was stored was made in. */
export const LEGACY_EVENT_ZONE = 'Asia/Jakarta';

/** Whether the runtime knows this IANA zone. */
export function isZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone === '') return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The zone this device is set to, which is where most creators are. */
export function deviceZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isZone(zone) ? zone : LEGACY_EVENT_ZONE;
  } catch {
    return LEGACY_EVENT_ZONE;
  }
}

/** The zone a draft's times are typed on: the one picked, else this device's. */
export function draftZone(zone: unknown): string {
  return isZone(zone) ? zone : deviceZone();
}

/** A stored zone, or the zone a roll without one was made in. */
export function eventZoneOr(zone: unknown): string {
  return isZone(zone) ? zone : LEGACY_EVENT_ZONE;
}

/**
 * Every zone the runtime lists, for the creator's picker. Older Safari has no
 * `supportedValuesOf`; there the list is the device's zone, the legacy one
 * and the zone already chosen, which still lets a creator keep what they had.
 */
export function zoneChoices(current: string): string[] {
  let all: string[] = [];
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf;
    if (supported) all = supported('timeZone');
  } catch {
    all = [];
  }
  const extras = [current, deviceZone(), LEGACY_EVENT_ZONE].filter(isZone);
  return Array.from(new Set([...extras, ...all])).sort();
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** What the wall clock in `zone` reads at this moment. */
function wallClockAt(ms: number, zone: string): WallClock {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, part.value])
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
  };
}

/** How far ahead of UTC `zone` is at this moment, in minutes. */
function offsetMinutes(ms: number, zone: string): number {
  const wall = wallClockAt(ms, zone);
  const asUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute
  );
  return Math.round((asUtc - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

function offsetSuffix(minutes: number): string {
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/**
 * A wall-clock time in `zone` as the moment it names, written with that
 * zone's own offset ("2027-02-12T19:00:00+11:00").
 *
 * Daylight saving is found by asking the zone twice: once for a first guess
 * and once at the moment that guess lands on. A time that does not exist on
 * the day the clocks jump forward lands an hour later, as a phone would.
 */
export function wallTimeToIso(
  day: string,
  hour: number,
  minute: number,
  zone: string
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match || !isZone(zone)) return null;
  const [, y, m, d] = match.map(Number);
  const naive = Date.UTC(y, m - 1, d, hour, minute);
  if (isNaN(naive)) return null;

  // Two candidates, one per offset the zone has around this time; the one
  // whose wall clock reads what was typed wins. On the night the clocks jump
  // forward neither does, and the later one is taken.
  const first = offsetMinutes(naive, zone);
  const second = offsetMinutes(naive - first * 60_000, zone);
  const candidates = Array.from(new Set([first, second])).map(
    (offset) => naive - offset * 60_000
  );
  const reads = (ms: number) => {
    const wall = wallClockAt(ms, zone);
    return (
      wall.year === y &&
      wall.month === m &&
      wall.day === d &&
      wall.hour === hour &&
      wall.minute === minute
    );
  };
  const exact = candidates.filter(reads);
  const moment = exact.length ? Math.min(...exact) : Math.max(...candidates);
  const wall = wallClockAt(moment, zone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}T${pad(
    wall.hour
  )}:${pad(wall.minute)}:00${offsetSuffix(offsetMinutes(moment, zone))}`;
}

/** A moment as a `datetime-local` value on `zone`'s clock. */
export function isoToWallInput(iso: string, zone: string): string {
  const ms = Date.parse(iso);
  if (isNaN(ms)) return '';
  const wall = wallClockAt(ms, eventZoneOr(zone));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}T${pad(
    wall.hour
  )}:${pad(wall.minute)}`;
}

/** A `datetime-local` value, read on `zone`'s clock, as the moment it names. */
export function wallInputToIso(local: string, zone: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!match) return null;
  return wallTimeToIso(
    match[1],
    Number(match[2]),
    Number(match[3]),
    eventZoneOr(zone)
  );
}

/**
 * The short name people use for a zone at a given moment: WIB, AEDT, PST.
 *
 * Intl only knows the Indonesian names by offset, so the three Indonesian
 * zones are named here. Elsewhere a regional English locale is asked first,
 * because en-US calls Sydney "GMT+11" where en-AU says "AEDT".
 */
export function zoneLabel(zone: string, ms: number = Date.now()): string {
  const named: Record<string, string> = {
    'Asia/Jakarta': 'WIB',
    'Asia/Pontianak': 'WIB',
    'Asia/Makassar': 'WITA',
    'Asia/Jayapura': 'WIT',
  };
  if (named[zone]) return named[zone];
  const region = zone.split('/')[0];
  const locale =
    region === 'Australia'
      ? 'en-AU'
      : region === 'Europe'
        ? 'en-GB'
        : region === 'Pacific' && zone === 'Pacific/Auckland'
          ? 'en-NZ'
          : 'en-US';
  try {
    const part = new Intl.DateTimeFormat(locale, {
      timeZone: zone,
      timeZoneName: 'short',
    })
      .formatToParts(new Date(ms))
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? zone;
  } catch {
    return zone;
  }
}

/** A moment said on `zone`'s clock: "12 Feb 2027, 19:00 AEDT". */
export function sayInZone(iso: string, zone: string): string {
  const ms = Date.parse(iso);
  if (isNaN(ms)) return '';
  const clock = eventZoneOr(zone);
  const words = new Intl.DateTimeFormat('en-GB', {
    timeZone: clock,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(ms));
  return `${words} ${zoneLabel(clock, ms)}`;
}

/** A zone as a creator reads it in a picker: "Australia/Sydney (AEDT)". */
export function zoneChoiceLabel(zone: string): string {
  const label = zoneLabel(zone);
  const place = zone.replace(/_/g, ' ');
  return label && label !== zone ? `${place} (${label})` : place;
}
