import type { ReactNode } from 'react'
import { BrandMark } from './BrandMark'

export function PageShell({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-8">
      <header className="flex min-h-20 items-center justify-between gap-3">
        <BrandMark />
        {action}
      </header>
      <main className="flex flex-col gap-5">{children}</main>
    </div>
  )
}
