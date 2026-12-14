import { useEffect, useRef } from 'react'

/** One shared tooltip for every element with a data-tip attribute (charts, dots, buttons). Mouse and pen only. */
export function TooltipLayer() {
  const tip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = tip.current
    if (!el) return
    const hide = () => {
      el.hidden = true
    }
    const over = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest?.('[data-tip]')
      if (!t || e.pointerType === 'touch') return hide()
      el.textContent = t.getAttribute('data-tip')
      el.hidden = false
    }
    const move = (e: PointerEvent) => {
      if (el.hidden) return
      const w = el.offsetWidth
      const h = el.offsetHeight
      let x = e.clientX + 14
      let y = e.clientY - h - 12
      if (x + w > innerWidth - 8) x = e.clientX - w - 14
      if (y < 8) y = e.clientY + 20
      el.style.left = x + 'px'
      el.style.top = y + 'px'
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('scroll', hide, true)
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('scroll', hide, true)
    }
  }, [])
  return <div id="tip" ref={tip} role="tooltip" hidden />
}
