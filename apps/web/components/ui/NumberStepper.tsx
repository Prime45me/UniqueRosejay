'use client';

import type { InputHTMLAttributes } from 'react';
import { Icon } from '@/components/ui/Icon';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  /** Kept as text, so the field can be empty and a typed mistake can be reported instead of being changed. */
  value: string;
  onValueChange: (value: string) => void;
  min: number;
  max: number;
  /** What the buttons change, e.g. "guests". */
  unit: string;
};

const BUTTON = 'inline-flex h-11 w-12 shrink-0 items-center justify-center text-ink-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent';

/** Whole-number field with minus and plus buttons. The number can also be typed. */
export function NumberStepper({ value, onValueChange, min, max, unit, ...input }: Props) {
  const current = value.trim() === '' ? min - 1 : Math.trunc(Number(value));
  const known = Number.isFinite(current);
  const step = (by: number) => onValueChange(String(Math.min(max, Math.max(min, (known ? current : min - by) + by))));

  return (
    <div
      className={`flex items-center rounded-sm border bg-canvas transition-colors focus-within:border-accent ${input['aria-invalid'] ? 'border-status-negative' : 'border-hairline'}`}
    >
      <button type="button" aria-label={`Fewer ${unit}`} disabled={known && current <= min} onClick={() => step(-1)} className={BUTTON}>
        <Icon name="minus" className="h-3.5 w-3.5" />
      </button>
      <input
        {...input}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className="h-11 w-full min-w-0 border-x border-hairline bg-transparent text-center text-sm tabular-nums text-ink [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button type="button" aria-label={`More ${unit}`} disabled={known && current >= max} onClick={() => step(1)} className={BUTTON}>
        <Icon name="plus" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
