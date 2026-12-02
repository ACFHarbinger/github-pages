'use client';

import React, { useId } from 'react';
import { formatNumber } from './format';
import { fieldHint, fieldLabel } from './styles';

export interface ParamSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Linear step (default (max - min) / 100). Ignored for `scale="log"`. */
  step?: number;
  onChange: (value: number) => void;
  /** Visible and spoken value text (default: 3 significant digits + unit). */
  format?: (value: number) => string;
  unit?: string;
  /** `log` spaces positions evenly in log10 (learning rates, epsilons); min must be > 0. */
  scale?: 'linear' | 'log';
  /** Number of slider positions for `scale="log"` (default 120). */
  logSteps?: number;
  description?: string;
  disabled?: boolean;
  id?: string;
}

function roundSignificant(value: number, digits = 3): number {
  return value === 0 ? 0 : Number(value.toPrecision(digits));
}

/** Map a value to a log-slider position in [0, steps]. */
export function toLogPosition(value: number, min: number, max: number, steps: number): number {
  const lo = Math.log10(min);
  const hi = Math.log10(max);
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(((Math.log10(clamped) - lo) / (hi - lo)) * steps);
}

/** Map a log-slider position back to a value, rounded to 3 significant digits. */
export function fromLogPosition(position: number, min: number, max: number, steps: number): number {
  const lo = Math.log10(min);
  const hi = Math.log10(max);
  return roundSignificant(10 ** (lo + (position / steps) * (hi - lo)));
}

/**
 * Labelled range input with its value shown as text (`<output>`) and spoken
 * via `aria-valuetext`. Arrow keys, Page Up/Down, Home and End come from the
 * native control.
 */
export default function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  unit,
  scale = 'linear',
  logSteps = 120,
  description,
  disabled = false,
  id,
}: ParamSliderProps) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-slider`;
  const hintId = `${inputId}-hint`;
  const log = scale === 'log';
  if (log && !(min > 0)) throw new RangeError(`ParamSlider "${label}": log scale needs min > 0`);
  const text = format ? format(value) : `${formatNumber(value)}${unit ? ` ${unit}` : ''}`;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className={fieldLabel}>
          {label}
        </label>
        <output htmlFor={inputId} className="text-sm tabular-nums text-slate-900 dark:text-slate-100">
          {text}
        </output>
      </div>
      <input
        id={inputId}
        type="range"
        className="h-6 w-full cursor-pointer accent-sky-700 disabled:cursor-not-allowed dark:accent-sky-400"
        min={log ? 0 : min}
        max={log ? logSteps : max}
        step={log ? 1 : step ?? (max - min) / 100}
        value={log ? toLogPosition(value, min, max, logSteps) : value}
        aria-valuetext={text}
        aria-describedby={description ? hintId : undefined}
        disabled={disabled}
        onChange={(event) => {
          const raw = Number(event.currentTarget.value);
          onChange(log ? fromLogPosition(raw, min, max, logSteps) : raw);
        }}
      />
      {description ? (
        <p id={hintId} className={fieldHint}>
          {description}
        </p>
      ) : null}
    </div>
  );
}
