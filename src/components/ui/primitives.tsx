'use client';

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'border-[var(--border-accent)] bg-[#ffba40] text-[#091510] font-bold hover:bg-[#ffc864] shadow-lg shadow-amber-950/30',
  secondary:
    'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 text-[var(--text-primary)] font-semibold hover:border-[var(--border-strong)] hover:bg-[#163626]',
  ghost:
    'border-transparent bg-transparent text-[var(--text-secondary)] font-medium hover:border-[var(--border-subtle)] hover:bg-white/5 hover:text-white',
  danger:
    'border-rose-400/40 bg-rose-500/15 text-rose-100 font-semibold hover:border-rose-400 hover:bg-rose-500/25',
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-[42px] px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'min-h-[48px] px-5 py-3 text-base rounded-xl gap-2.5',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffba40] disabled:cursor-not-allowed disabled:opacity-45 ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    />
  );
}

export function Panel({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-2xl backdrop-blur-xl ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function Card({
  active = false,
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { active?: boolean }) {
  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        active
          ? 'border-[var(--border-accent)] bg-amber-400/10'
          : 'border-[var(--border-subtle)] bg-white/[0.04] hover:border-[var(--border-strong)] hover:bg-white/[0.08]'
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className = '',
}: {
  items: { id: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-black/30 p-1 ${className}`}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-[#ffba40] ${
              selected
                ? 'bg-[#ffba40] text-[#091510] shadow'
                : 'text-[var(--text-secondary)] hover:bg-white/5 hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3.5 py-2.5 transition hover:border-[var(--border-strong)]">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-[var(--text-primary)]">{label}</span>
        {description && (
          <span className="block text-xs text-[var(--text-muted)]">{description}</span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
          checked
            ? 'border-amber-300 bg-[#ffba40]'
            : 'border-white/20 bg-white/10'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full transition ${
            checked ? 'translate-x-5.5 bg-[#091510]' : 'translate-x-1 bg-white/80'
          }`}
        />
      </button>
    </label>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (val: number) => string;
  onChange: (next: number) => void;
}) {
  return (
    <label className="block rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3.5 py-2.5">
      <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-[var(--text-primary)]">
        <span>{label}</span>
        <span className="font-mono text-xs font-semibold text-[#ffba40]">
          {format ? format(value) : value}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer accent-[#ffba40]"
      />
    </label>
  );
}

export function KeyHint({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[24px] items-center justify-center rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#ffda8a]">
      {children}
    </kbd>
  );
}
