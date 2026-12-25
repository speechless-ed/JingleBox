import { useId, type InputHTMLAttributes } from 'react'

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }

export function Input({ label, error, className = '', id, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = `${inputId}-error`

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-medium text-muted">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`min-h-14 w-full rounded-lg border bg-surface px-4 text-base text-fg placeholder:text-muted/70 ${error ? 'border-primary-edge' : 'border-glass-border'} ${className}`}
        {...props}
      />
      {error && (
        <p id={errorId} className="text-sm text-accent-soft">
          {error}
        </p>
      )}
    </div>
  )
}
