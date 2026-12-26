import type { ReactNode } from 'react'
import { TIP } from './tips.ts'
import type { Category } from './types.ts'

export function Waiting({ children }: { children: ReactNode }) {
  return <p className="waiting" role="status"><span className="dots" aria-hidden="true"><i /><i /><i /></span>{children}</p>
}

export function Tip({ category }: { category: Category }) {
  return <p className="tip"><b>One thing to try.</b> {TIP[category]}</p>
}

type Action = [label: string, run: () => void]

export function Problem({ title, message, actions }: { title: string; message: string; actions: Action[] }) {
  return (
    <div className="problem" role="alert">
      <h2>{title}</h2>
      <p>{message}</p>
      <div className="row">
        {actions.map(([label, run], i) => <button key={label} className={i ? 'secondary' : 'primary'} onClick={run}>{label}</button>)}
      </div>
    </div>
  )
}
