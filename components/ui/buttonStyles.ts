export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-brand-ink border border-transparent hover:bg-brand-hover active:translate-y-px shadow-sm',
  secondary:
    'bg-surface text-ink border border-line hover:bg-subtle active:translate-y-px shadow-sm',
  ghost:
    'bg-transparent text-ink border border-transparent hover:bg-subtle active:translate-y-px',
  danger:
    'bg-danger text-white border border-transparent hover:opacity-90 active:translate-y-px shadow-sm',
};

export const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3 py-2 text-sm gap-1.5 rounded-md',
  md: 'min-h-[48px] px-4 py-2.5 text-sm gap-2 rounded-md',
  lg: 'min-h-[52px] px-6 py-3 text-base gap-2.5 rounded-md',
};

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra = '',
): string {
  return `ds-focus inline-flex items-center justify-center whitespace-nowrap font-medium transition-all duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 select-none ${BUTTON_VARIANT_CLASSES[variant]} ${BUTTON_SIZE_CLASSES[size]} ${extra}`.trim();
}
