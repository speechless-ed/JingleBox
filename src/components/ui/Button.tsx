import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }

const variants: Record<Variant, string> = {
  primary: 'border-primary-edge bg-primary shadow-(--shadow-card) enabled:hover:bg-primary-strong',
  secondary: 'border-accent bg-glass enabled:hover:bg-surface-secondary',
}

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-full border px-6 text-[17px] font-semibold text-fg transition-[background-color,transform] duration-200 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    />
  )
}
