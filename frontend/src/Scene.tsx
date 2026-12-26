import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from './api.ts'
import type { Choice } from './Choose.tsx'
import { Ending } from './Ending.tsx'
import { useLoad } from './hooks.ts'
import { Problem, Waiting } from './Parts.tsx'
import { Turn } from './Turn.tsx'
import type { Judgement } from './types.ts'

export function Scene({ scene, language, onLeave, onAgain }: Choice & { onLeave: () => void; onAgain: () => void }) {
  const { result, reload } = useLoad(() => api.scene(scene.id, language.code))
  const [at, setAt] = useState(0)
  const [tries, setTries] = useState<Record<string, Judgement[]>>({})
  const slot = document.getElementById('top-slot')

  if (result.state === 'loading') return <Waiting>Setting the stage…</Waiting>
  if (result.state === 'error') {
    return <Problem title="This scene didn’t load." message={result.message} actions={[['Try again', reload], ['Choose another scene', onLeave]]} />
  }

  const { turns, title } = result.value
  const turn = turns[at]
  if (!turn) {
    return <Ending title={title} tries={turns.flatMap((t) => (tries[t.id] ? [tries[t.id]] : []))} skipped={turns.length - Object.keys(tries).length} onAgain={onAgain} onLeave={onLeave} />
  }

  return (
    <>
      {slot && createPortal(
        <div className="progress">
          <p>Turn {at + 1} of {turns.length}<span className="scene-title">{title}</span></p>
          <button className="quiet" onClick={onLeave}>Leave</button>
        </div>, slot)}
      <Turn
        key={turn.id}
        sceneId={scene.id}
        language={language}
        turn={turn}
        next={turns[at + 1]}
        onTries={(judged) => setTries((all) => ({ ...all, [turn.id]: judged }))}
        onNext={() => setAt(at + 1)}
      />
    </>
  )
}
