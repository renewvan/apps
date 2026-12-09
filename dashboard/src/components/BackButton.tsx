import { Button } from '@heroui/react'
import { ChevronLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * A navigation bar's back button: the chevron and the name of the page it goes back to, like a
 * mobile navigation bar's. 44px tall, for gloves. Used by the Settings subpage bar and by the
 * phone header of a page pushed over the tabs (Settings, Alerts, Map).
 */
export function BackButton({
  label,
  onPress,
  className,
}: {
  /** The page it goes back to. */
  label: string
  onPress: () => void
  className?: string
}) {
  return (
    <Button
      variant="ghost"
      className={cn('min-h-11 max-w-full gap-0.5 justify-self-start pr-3 pl-1', className)}
      onPress={onPress}
    >
      <ChevronLeft aria-hidden="true" className="size-6 shrink-0" />
      <span className="truncate text-base">{label}</span>
    </Button>
  )
}
