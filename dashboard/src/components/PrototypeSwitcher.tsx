// PROTOTYPE (hub #225): throwaway variant switcher, never merged to main.
import { useEffect } from 'react'

export function PrototypeSwitcher({
  variants,
  current,
  onChange,
}: {
  variants: { key: string; name: string }[]
  current: string
  onChange: (key: string) => void
}) {
  const i = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  )
  const step = (d: number) => onChange(variants[(i + d + variants.length) % variants.length].key)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowLeft') step(-1)
      if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  if (!import.meta.env.DEV) return null
  return (
    <div className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-fuchsia-600 px-4 py-2 font-mono text-sm text-white shadow-xl">
      <button type="button" onClick={() => step(-1)} aria-label="Previous variant">
        ◀
      </button>
      <span>
        {variants[i].key} ({variants[i].name})
      </span>
      <button type="button" onClick={() => step(1)} aria-label="Next variant">
        ▶
      </button>
    </div>
  )
}
