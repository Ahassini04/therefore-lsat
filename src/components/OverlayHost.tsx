import { useEffect, useSyncExternalStore } from 'react'
import { Exam } from '../features/exam/Exam'
import { Learn } from '../features/runner/Learn'
import { SessionResult, SprintResult, TestResult } from '../features/runner/Results'
import { Review } from '../features/runner/Review'
import { Sprint } from '../features/runner/Sprint'
import { Overlays, type OverlayEntry } from './overlays'

function View({ entry: { id, spec } }: { entry: OverlayEntry }) {
  switch (spec.kind) {
    case 'learn':
      return <Learn id={id} title={spec.title} sub={spec.sub} ids={spec.ids} again={spec.again} />
    case 'sprint':
      return <Sprint id={id} day={spec.day} ids={spec.ids} start={spec.start} a={spec.a} />
    case 'exam':
      return <Exam id={id} />
    case 'review':
      return <Review id={id} items={spec.items} title={spec.title} start={spec.start} />
    case 'sessionResult':
      return <SessionResult id={id} title={spec.title} sub={spec.sub} res={spec.res} again={spec.again} />
    case 'sprintResult':
      return <SprintResult id={id} day={spec.day} sc={spec.sc} at={spec.at} res={spec.res} prevBest={spec.prevBest} />
    case 'testResult':
      return <TestResult id={id} rec={spec.rec} />
  }
}

export function OverlayHost() {
  const list = useSyncExternalStore(Overlays.subscribe, Overlays.get)
  useEffect(() => {
    document.body.classList.toggle('locked', list.length > 0)
  }, [list.length])
  return (
    <>
      {list.map((e) => (
        <View key={e.id} entry={e} />
      ))}
    </>
  )
}
