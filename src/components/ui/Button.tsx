import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary'

type Size = 'md' | 'sm'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }

const variants: Record<Variant, string> = {
  primary: 'border-primary-edge bg-primary shadow-(--shadow-card) enabled:hover:bg-primary-strong',
  secondary: 'border-accent bg-glass enabled:hover:bg-surface-secondary',
}

// Sizes are a prop because a className can't reliably override another Tailwind class.
const sizes: Record<Size, string> = {
  md: 'min-h-14 px-6 text-[17px]',
  sm: 'min-h-12 px-4 text-sm whitespace-nowrap',
}

export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border font-semibold text-fg transition-[background-color,transform] duration-200 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  )
}
