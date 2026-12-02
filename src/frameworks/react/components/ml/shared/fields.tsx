'use client';

import React, { useId } from 'react';
import { fieldHint, fieldLabel, inputControl } from './styles';

export interface Option<V extends string = string> {
  value: V;
  label: string;
  /** Spoken/visible extra detail for choice pills (rendered as hint text in selects). */
  description?: string;
  disabled?: boolean;
}

export interface SelectFieldProps<V extends string> {
  label: string;
  value: V;
  options: readonly Option<V>[];
  onChange: (value: V) => void;
  description?: string;
  disabled?: boolean;
  id?: string;
}

/** Labelled native `<select>`: the most robust choice for long option lists and mobile. */
export function SelectField<V extends string>({ label, value, options, onChange, description, disabled, id }: SelectFieldProps<V>) {
  const autoId = useId();
  const selectId = id ?? `${autoId}-select`;
  const hintId = `${selectId}-hint`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={selectId} className={fieldLabel}>
        {label}
      </label>
      <select
        id={selectId}
        className={inputControl}
        value={value}
        disabled={disabled}
        aria-describedby={description ? hintId : undefined}
        onChange={(event) => onChange(event.currentTarget.value as V)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {description ? (
        <p id={hintId} className={fieldHint}>
          {description}
        </p>
      ) : null}
    </div>
  );
}

export interface ChoiceGroupProps<V extends string> {
  /** Legend for the radio group. */
  label: string;
  value: V;
  options: readonly Option<V>[];
  onChange: (value: V) => void;
  disabled?: boolean;
  /** Visually hide the legend (it is still read). */
  hideLabel?: boolean;
}

/**
 * Small set of mutually exclusive choices (2-5) shown as pills. Native radio
 * inputs, so arrow keys move the selection and screen readers announce
 * "radio, 2 of 4".
 */
export function ChoiceGroup<V extends string>({ label, value, options, onChange, disabled, hideLabel }: ChoiceGroupProps<V>) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1" disabled={disabled}>
      <legend className={hideLabel ? 'sr-only' : `${fieldLabel} mb-1`}>{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const optionId = `${name}-${option.value}`;
          return (
            <span key={option.value} className="relative">
              <input
                id={optionId}
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
              <label
                htmlFor={optionId}
                title={option.description}
                className="pointer-events-none inline-flex min-h-[2rem] items-center rounded-full border border-slate-300 px-3 py-1 text-sm text-slate-700 peer-checked:border-sky-700 peer-checked:bg-sky-700 peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-500 peer-disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:peer-checked:border-sky-400 dark:peer-checked:bg-sky-400 dark:peer-checked:text-slate-950"
              >
                {option.label}
              </label>
            </span>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface CheckboxFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export function CheckboxField({ label, checked, onChange, description, disabled, id }: CheckboxFieldProps) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-checkbox`;
  const hintId = `${inputId}-hint`;
  return (
    <div className="flex items-start gap-2">
      <input
        id={inputId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-sky-700 dark:accent-sky-400"
        checked={checked}
        disabled={disabled}
        aria-describedby={description ? hintId : undefined}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <div className="flex flex-col">
        <label htmlFor={inputId} className={fieldLabel}>
          {label}
        </label>
        {description ? (
          <p id={hintId} className={fieldHint}>
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}
