/** Wraps the current text selection inside `root` in <mark class="hl hN">. Returns false if nothing was selected there. */
export function highlightSelection(root: HTMLElement, color: number): boolean {
  const sel = getSelection()
  if (!sel || !sel.rangeCount || sel.isCollapsed) return false
  const range = sel.getRangeAt(0)
  const nodes: Text[] = []
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (w.nextNode()) {
    const n = w.currentNode as Text
    if (range.intersectsNode(n) && n.nodeValue?.trim()) nodes.push(n)
  }
  if (!nodes.length) return false
  const { startContainer: sc, startOffset: so, endContainer: ec, endOffset: eo } = range
  for (const n of nodes) {
    const len = n.nodeValue?.length ?? 0
    const a = n === sc ? so : 0
    const b = n === ec ? eo : len
    if (b <= a) continue
    let t: Text = n
    if (a > 0) t = t.splitText(a)
    if (b - a < (t.nodeValue?.length ?? 0)) t.splitText(b - a)
    const m = document.createElement('mark')
    m.className = 'hl h' + color
    t.parentNode?.insertBefore(m, t)
    m.appendChild(t)
  }
  sel.removeAllRanges()
  return true
}

/** The highlightable root that holds the current selection, if any. */
export function selectionRoot(container: HTMLElement, fallback: EventTarget | null): HTMLElement | null {
  const sel = getSelection()
  const pick = (n: Node | null | undefined) => {
    const el = n ? (n.nodeType === 1 ? (n as Element) : n.parentElement) : null
    return el?.closest<HTMLElement>('.hlroot') ?? null
  }
  const root = pick(sel?.focusNode) ?? pick(sel?.anchorNode) ?? (fallback instanceof Element ? fallback.closest<HTMLElement>('.hlroot') : null)
  return root && container.contains(root) ? root : null
}

/** Removes one highlight; returns the root whose markup changed. */
export function unwrapMark(mark: HTMLElement): HTMLElement | null {
  const root = mark.closest<HTMLElement>('.hlroot')
  mark.replaceWith(...Array.from(mark.childNodes))
  root?.normalize()
  return root
}
