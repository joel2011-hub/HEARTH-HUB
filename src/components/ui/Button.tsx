import React from 'react';
import { Check, Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  succeeded?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  succeeded = false,
  icon,
  children,
  className = '',
  disabled,
  type = 'button',
  style,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap shrink-0 rounded-2xl transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--hb-accent)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

  const sizes: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'min-h-[36px] px-3.5 py-1.5 text-xs',
    md: 'min-h-[42px] px-4.5 py-2 text-sm',
    lg: 'min-h-[48px] px-6 py-2.5 text-sm',
  };

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[var(--hb-accent)] hover:bg-[var(--hb-accent-hover)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_8px_20px_-8px_var(--hb-accent)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.42),0_12px_26px_-8px_var(--hb-accent)]',
    secondary:
      'glass-subtle text-[#0E131B] dark:text-[#F4F6FA] hover:bg-white/80 dark:hover:bg-white/12',
    outline:
      'bg-white/60 dark:bg-white/[0.05] backdrop-blur-md border border-black/10 dark:border-white/15 text-[#0E131B] dark:text-[#F4F6FA] hover:bg-white/90 dark:hover:bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.72)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]',
    ghost:
      'bg-transparent text-[#4B5565] hover:bg-black/[0.05] hover:text-[#0E131B] dark:text-[#A5B0C0] dark:hover:bg-white/[0.08] dark:hover:text-[#F4F6FA]',
    danger:
      'bg-[#C6382B] text-white hover:bg-[#A92D22] dark:bg-[#D4473A] dark:hover:bg-[#BA392D] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      style={style}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : succeeded ? (
        <Check className="h-4 w-4" aria-hidden="true" />
      ) : icon ? (
        <span className="shrink-0" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </button>
  );
};
