import type { HTMLAttributes } from 'react'

export function GlassCard({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-xl border border-glass-border bg-glass p-5 shadow-(--shadow-card) backdrop-blur-(--glass-blur) ${className}`}
      {...props}
    />
  )
}
