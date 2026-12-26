import { useStepFocus } from './hooks.ts'
import { ArrivedIcon, FellIcon } from './Icons.tsx'
import { plural } from './names.ts'
import { Tip } from './Parts.tsx'
import { CATEGORY_NAME, improvement, patternSentence, tally } from './pattern.ts'
import type { Judgement } from './types.ts'

interface Props { title: string; tries: Judgement[][]; skipped: number; onAgain: () => void; onLeave: () => void }

export function Ending({ title, tries, skipped, onAgain, onLeave }: Props) {
  const units = tries.flatMap(([first]) => first.units)
  const tallies = tally(units)
  const { headline, caveat, weak } = patternSentence(tallies)
  const better = improvement(tries)
  const unclear = units.filter((u) => u.status === 'unclear').length
  const root = useStepFocus<HTMLDivElement>(null)

  return (
    <div ref={root} className="ending">
      <p className="scene-over">{title}</p>
      <h1 tabIndex={-1} data-focus>{headline}</h1>
      {caveat && <p className="caveat">{caveat}</p>}
      {tallies.length > 0 && (
        <section className="paper ledger" aria-label="What you carried, by kind of fact">
          <table>
            <thead><tr><th scope="col">On your first try</th><th scope="col">Crossed</th><th scope="col">Lost or changed</th></tr></thead>
            <tbody>
              {tallies.map(({ category, kept, lost }) => (
                <tr key={category}>
                  <th scope="row">{CATEGORY_NAME[category]}</th>
                  <td><Marks n={kept} kind="kept" /></td>
                  <td><Marks n={lost} kind="lost" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {better && (
        <p>On what you retried. First try: {better.first} of {better.total}. After retrying: {better.last} of {better.total}.</p>
      )}
      {(unclear > 0 || skipped > 0) && (
        <p className="hint">
          Not counted: {[unclear > 0 && `${plural(unclear, 'fact')} we couldn’t judge`, skipped > 0 && `${plural(skipped, 'turn')} you skipped`].filter(Boolean).join(' and ')}.
        </p>
      )}
      {weak && <Tip category={weak} />}
      <p className="say-all">Say all of it.</p>
      <div className="row centre">
        <button className="primary big" onClick={onAgain}>Play this scene again</button>
        <button className="secondary" onClick={onLeave}>Choose another scene</button>
      </div>
    </div>
  )
}

function Marks({ n, kind }: { n: number; kind: 'kept' | 'lost' }) {
  const Icon = kind === 'kept' ? ArrivedIcon : FellIcon
  return (
    <span className={`marks ${kind} ${n ? '' : 'none'}`}>
      <b>{n}</b>
      <span aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i}><Icon /></i>)}</span>
    </span>
  )
}
