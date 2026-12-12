import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  children: React.ReactNode
}

export function EmptyState({ icon: Icon, title, children }: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="rounded-full bg-surface-2 p-3 text-muted">
        <Icon className="size-6" aria-hidden />
      </div>
      <h2 className="font-medium text-fg">{title}</h2>
      <p className="max-w-72 text-muted text-sm">{children}</p>
    </div>
  )
}
