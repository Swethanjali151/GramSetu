'use client';

import { Upload } from 'lucide-react';
import React from 'react';

interface FieldWrapperProps {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
  children: React.ReactNode;
}

export function FieldWrapper({ id, label, helperText, error, children }: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${id}-help`} className="text-sm text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE =
  'ds-focus w-full rounded-sm border border-line bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70 transition-colors duration-150 hover:border-line-strong focus:border-brand disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-60';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { id, label, helperText, error, className = '', ...props },
  ref,
) {
  const inputId = id || props.name || 'input-field';
  const control = (
    <input
      ref={ref}
      id={inputId}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={
        error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined
      }
      className={`${CONTROL_BASE} min-h-[48px] ${
        error ? 'border-danger focus:border-danger' : ''
      } ${className}`}
      {...props}
    />
  );

  if (!label) return control;
  return (
    <FieldWrapper id={inputId} label={label} helperText={helperText} error={error}>
      {control}
    </FieldWrapper>
  );
});

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, label, helperText, error, className = '', children, ...props },
  ref,
) {
  const selectId = id || props.name || 'select-field';
  const control = (
    <select
      ref={ref}
      id={selectId}
      aria-invalid={error ? 'true' : undefined}
      className={`${CONTROL_BASE} min-h-[48px] ${
        error ? 'border-danger focus:border-danger' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );

  if (!label) return control;
  return (
    <FieldWrapper id={selectId} label={label} helperText={helperText} error={error}>
      {control}
    </FieldWrapper>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, label, helperText, error, className = '', ...props },
  ref,
) {
  const areaId = id || props.name || 'textarea-field';
  const control = (
    <textarea
      ref={ref}
      id={areaId}
      aria-invalid={error ? 'true' : undefined}
      className={`${CONTROL_BASE} min-h-[96px] py-3 ${
        error ? 'border-danger focus:border-danger' : ''
      } ${className}`}
      {...props}
    />
  );

  if (!label) return control;
  return (
    <FieldWrapper id={areaId} label={label} helperText={helperText} error={error}>
      {control}
    </FieldWrapper>
  );
});

export interface FileUploaderProps {
  id: string;
  label: string;
  helperText?: string;
  accept?: string;
  multiple?: boolean;
  capture?: 'user' | 'environment';
  disabled?: boolean;
  buttonLabel?: string;
  progressPct?: number | null;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export function FileUploader({
  id,
  label,
  helperText,
  accept,
  multiple,
  capture,
  disabled,
  buttonLabel = 'Choose file',
  progressPct = null,
  onChange,
}: FileUploaderProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <label
        htmlFor={id}
        className={`ds-focus flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed border-line-strong bg-subtle px-4 py-3 text-sm transition hover:border-brand ${
          disabled ? 'pointer-events-none opacity-50' : ''
        }`}
      >
        <span className="flex items-center gap-2.5 font-medium text-ink">
          <Upload className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          <span>{buttonLabel}</span>
        </span>
        {helperText ? <span className="text-sm text-muted">{helperText}</span> : null}
        <input
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          capture={capture}
          disabled={disabled}
          onChange={onChange}
          className="sr-only"
        />
      </label>
      {progressPct !== null ? (
        <div className="flex flex-col gap-1" aria-live="polite">
          <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full bg-brand transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-sm font-medium text-brand tabular-nums">{progressPct}%</span>
        </div>
      ) : null}
    </div>
  );
}
