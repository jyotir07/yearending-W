import type { ReactNode } from 'react'

const icon = (children: ReactNode) => () => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const PlayIcon = icon(<path d="M7 4.5v15l12-7.5z" fill="currentColor" />)
export const StopIcon = icon(<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />)
export const MicIcon = icon(<><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>)
export const KeysIcon = icon(<><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14.2h8" /></>)
export const ArrivedIcon = icon(<path d="M4.5 12.5l5 5L19.5 7" />)
export const ChangedIcon = icon(<path d="M3 8.5h9l-3 7h12" />)
export const FellIcon = icon(<path d="M12 4v15M5.5 13l6.5 6.5 6.5-6.5" />)
export const UnclearIcon = icon(<path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3M12 18.7v.01" />)
