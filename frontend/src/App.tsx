import { useState } from 'react'
import { MOCK } from './api.ts'
import { Choose, type Choice } from './Choose.tsx'
import { Opening } from './Opening.tsx'
import { Scene } from './Scene.tsx'
import { PaperFilter } from './Stage.tsx'

const SEEN = 'dubhashi.opening-seen'

// Storage throws when cookies are blocked. Then the opening just plays every visit.
const seen = () => { try { return localStorage.getItem(SEEN) === '1' } catch { return false } }
const markSeen = () => { try { localStorage.setItem(SEEN, '1') } catch { /* see above */ } }

type View = { at: 'opening' } | { at: 'choose' } | { at: 'scene'; choice: Choice; run: number }

export function App() {
  const [view, setView] = useState<View>(() => ({ at: seen() ? 'choose' : 'opening' }))
  const choose = () => setView({ at: 'choose' })

  return (
    <>
      <PaperFilter />
      <header className="top">
        <p className="wordmark">Dubhashi <span lang="hi">दुभाषी</span></p>
        <div id="top-slot" />
      </header>
      {MOCK && <p className="mock">Sample mode. The voices, transcripts and results are made up, and Dadi’s lines stay in Hindi.</p>}
      <main>
        {view.at === 'opening' && <Opening onDone={() => { markSeen(); choose() }} />}
        {view.at === 'choose' && (
          <Choose onReplay={() => setView({ at: 'opening' })} onStart={(choice) => setView({ at: 'scene', choice, run: 0 })} />
        )}
        {view.at === 'scene' && (
          <Scene
            key={view.run}
            {...view.choice}
            onLeave={choose}
            onAgain={() => setView({ ...view, run: view.run + 1 })}
          />
        )}
      </main>
      <footer>Practice only. All patients are fictional.</footer>
    </>
  )
}
