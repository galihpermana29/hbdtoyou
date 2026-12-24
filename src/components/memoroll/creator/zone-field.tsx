'use client';

import { useMemo } from 'react';

import { zoneChoiceLabel, zoneChoices } from '@/lib/memoroll-timezone';
import { GlobeIcon } from '../ui/icons';
import { colour, type } from '../ui/tokens';

/**
 * The clock the roll's times are typed on (2026-12-24).
 *
 * It starts on this device's zone, which is right for a creator setting up
 * where the event is, and is a field rather than a fact because a creator in
 * Jakarta can be setting up a wedding in Sydney. Drawn as the same pill as
 * the date and the hour beside it, with the platform's own list inside.
 */
export default function ZoneField({
  value,
  onChange,
}: {
  value: string;
  onChange: (zone: string) => void;
}) {
  const choices = useMemo(
    () =>
      zoneChoices(value).map((zone) => ({
        zone,
        label: zoneChoiceLabel(zone),
      })),
    [value]
  );

  return (
    <div className="flex w-full flex-col gap-[12px]">
      <div className="flex flex-col gap-[2px]">
        <label
          htmlFor="memoroll-time-zone"
          className={type.label}
          style={{ color: '#000000', fontFamily: 'var(--font-mr-body)' }}>
          Time zone
        </label>
        <p
          className={type.body}
          style={{ color: colour.muted, fontFamily: 'var(--font-mr-body)' }}>
          The venue&apos;s local time. Change it if the event is somewhere else.
        </p>
      </div>
      <div
        className="flex items-center gap-[10px] rounded-full px-[16px] py-[8px]"
        style={{
          background: colour.field,
          border: '1px solid rgba(0, 0, 0, 0.2)',
        }}>
        <span className="flex shrink-0" style={{ color: colour.flame }}>
          <GlobeIcon className="h-[24px] w-[24px]" />
        </span>
        <select
          id="memoroll-time-zone"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`min-w-0 flex-1 cursor-pointer bg-transparent outline-none ${type.label}`}
          style={{ color: colour.ink, fontFamily: 'var(--font-mr-body)' }}>
          {choices.map(({ zone, label }) => (
            <option key={zone} value={zone}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
