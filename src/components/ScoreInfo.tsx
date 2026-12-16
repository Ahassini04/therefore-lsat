import { PTS_RIGHT, PTS_WRONG, SPRINT_N } from '../lib/daily'

/** A small "how is this scored?" disclosure for the daily sprint. */
export function ScoreInfo({ open = false }: { open?: boolean }) {
  return (
    <details className="scoreinfo" open={open}>
      <summary>
        <span className="i" aria-hidden="true">
          i
        </span>
        How the sprint score works
      </summary>
      <div className="body">
        <ul>
          <li>
            <b>+{PTS_RIGHT}</b> for each right answer
          </li>
          <li>
            <b>−{Math.abs(PTS_WRONG)}</b> for each wrong answer
          </li>
          <li>
            <b>0</b> for a skip
          </li>
          <li>
            <b>Time bonus</b> if you reach the end of all {SPRINT_N} questions early: a point for every 10 seconds left, scaled by your right answers minus your wrong ones. Racing through carelessly earns no bonus
          </li>
        </ul>
        <p>
          Guessing at random averages out to zero, so rushing doesn’t pay, but every extra question you get right does. Answer what you can do well, skip what would
          eat your clock, and keep moving.
        </p>
        <p className="small">
          Example: 11 right, 3 wrong and 1 skip with the clock run out is 11 × {PTS_RIGHT} − 3 = <b>41</b>. Five right and nothing else is <b>20</b>; five right
          and ten wrong is <b>10</b>.
        </p>
      </div>
    </details>
  )
}
