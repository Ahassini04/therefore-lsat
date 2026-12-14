import type { ReactNode } from 'react'

const PATHS = {
  gear: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cross: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  dash: <path d="M6.5 12h11" />,
  strike: (
    <>
      <path d="M4 12h16" />
      <path d="M16 7.5c-.5-1.5-2-2.5-4-2.5-2.3 0-4 1.2-4 3 0 1.1.6 1.9 1.8 2.5M8 16.5c.5 1.6 2.1 2.5 4.1 2.5 2.3 0 4-1.2 4-3.1 0-.6-.2-1.2-.6-1.6" />
    </>
  ),
  flag: <path d="M5 21V4.5M5 4.5h11.5l-2.2 4 2.2 4H5" />,
  pen: (
    <>
      <path d="M14.5 5.5l4 4-8.5 8.5H6v-4z" />
      <path d="M12.5 7.5l4 4M4 21h7" />
    </>
  ),
  erase: (
    <>
      <path d="M8 20h12" />
      <path d="M5.4 14.6l8.2-8.2a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H8.8z" />
    </>
  ),
  dirs: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </>
  ),
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  eye: (
    <>
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof PATHS

/** Stroke icon. `plain` leaves sizing and colour to the surrounding CSS. */
export function Icon({ name, plain = false }: { name: IconName; plain?: boolean }) {
  return (
    <svg className={plain ? undefined : 'i'} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="5.5" r="3.2" />
      <circle cx="5" cy="18" r="3.2" />
      <circle cx="19" cy="18" r="3.2" />
    </svg>
  )
}
