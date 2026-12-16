import { useStoreVersion } from '../hooks'
import { WHY, WHY_CODES, Why } from '../lib/review'

/** "Why did you miss it?" — one tap to tag a wrong answer, tap again to clear. */
export function WhyMissed({ qid }: { qid: string }) {
  useStoreVersion()
  const cur = Why.get(qid)
  return (
    <div className="whymiss" role="group" aria-label="Why did you miss it?">
      <span className="q">Why did you miss it?</span>
      <div className="chips">
        {WHY_CODES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={cur === c} data-tip={WHY[c].d} onClick={() => Why.set(qid, cur === c ? null : c)}>
            {WHY[c].n}
          </button>
        ))}
      </div>
      {cur && <span className="small">Saved. It shows up in Stats under “Why you miss”.</span>}
    </div>
  )
}
