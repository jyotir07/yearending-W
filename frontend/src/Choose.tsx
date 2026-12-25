import { useState } from 'react'
import { api } from './api.ts'
import { useLoad, useStepFocus } from './hooks.ts'
import { plural } from './names.ts'
import { Problem, Waiting } from './Parts.tsx'
import type { Language, SceneCard } from './types.ts'

export interface Choice { scene: SceneCard; language: Language }

export function Choose({ onStart, onReplay }: { onStart: (c: Choice) => void; onReplay: () => void }) {
  const { result, reload } = useLoad(api.catalogue)
  const [code, setCode] = useState('')
  const root = useStepFocus<HTMLDivElement>(result.state)

  if (result.state === 'loading') return <Waiting>Opening the programme…</Waiting>
  if (result.state === 'error') return <Problem title="The scenes didn’t load." message={result.message} actions={[['Try again', reload]]} />

  const { scenes, languages } = result.value
  const language = languages.find((l) => l.code === code) ?? languages[0]

  return (
    <div ref={root} className="choose">
      <div className="intro">
        <h1 tabIndex={-1} data-focus>Tonight, you speak for Dadi.</h1>
        <p>Dadi speaks {language.name}. Her doctor speaks English. You stand between them and carry what each one says.</p>
        <fieldset>
          <legend>Dadi speaks</legend>
          <div className="languages">
            {languages.map((l) => (
              <label key={l.code} className="language">
                <input type="radio" name="language" checked={l === language} onChange={() => setCode(l.code)} />
                <span className="native" lang={l.code}>{l.native_name}</span>
                <span className="english">{l.name}</span>
                {!l.reviewed && <span className="unchecked">Not yet checked</span>}
              </label>
            ))}
          </div>
          {!language.reviewed && <p className="hint">Dadi’s {language.name} lines were written by hand but are not yet checked by a native speaker.</p>}
        </fieldset>
        <button className="quiet" onClick={onReplay}>Watch the opening again</button>
      </div>
      <section className="programme paper" aria-labelledby="programme">
        <h2 id="programme">Tonight’s scenes</h2>
        <ol>
          {scenes.map((scene) => (
            <li key={scene.id}>
              <button onClick={() => onStart({ scene, language })}>
                <span className="title">{scene.title}</span>
                <span className="summary">{scene.summary}</span>
                <span className="turns">{plural(scene.turn_count, 'turn')}<b>Begin</b></span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
