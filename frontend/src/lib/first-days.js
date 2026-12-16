// Copyright (C) 2026 Juan Jose Perez Sanchez — 2J Fitness Center
// SPDX-License-Identifier: AGPL-3.0-or-later
// A new member's first 30 days: a few small steps, week by week. Each one is ticked by what the member has really done (their plan, their workouts, their weigh-ins);
// nothing is stored except "put it away" (S.firstDays.hidden). A step from a past week is just the next thing to do, never something missed.
import { effortOf } from './history.js'
import { uxOn } from './features.js'
import { orderedBodyWeightSeries } from './bodyweight.js'
import { premiumState } from './premium.js'

export const FIRST_DAYS = 30
const DAY = 864e5
const noon = iso => new Date(iso.slice(0, 10) + 'T12:00:00').getTime()

const sessions = n => S => (S.workouts || []).length >= n
const STEPS = [
  { id: 'plan', week: 1, icon: 'clipboard', title: 'Have your plan ready', tip: 'Three questions and the app prepares your week. You can change it whenever you like.',
    done: S => (S.routines || []).length > 0 || !!premiumState(S).active || (S.workouts || []).length > 0 },
  { id: 'first', week: 1, icon: 'dumbbell', title: 'Do your first workout', tip: 'Choose a weight that lets you finish with two more repetitions in you. Today is about learning the movements.', done: sessions(1) },
  { id: 'weight', week: 1, icon: 'scale', title: 'Write down your weight', tip: 'It is only your starting point, to see the change later.', when: S => uxOn(S, 'bodyweight'),
    done: S => orderedBodyWeightSeries(S).length > 0 },
  { id: 'three', week: 2, icon: 'calendar', title: 'Reach 3 workouts', tip: 'Leave a day of rest between two sessions of the same muscles. A little soreness in the first weeks is normal; sharp pain is not: tell the staff.', done: sessions(3) },
  { id: 'effort', week: 2, icon: 'bolt', title: 'Say how hard a set was', tip: 'After a set, note how many more you could have done. With that the app knows when to raise the weight.', when: S => effortOf(S) !== 'none',
    done: S => (S.workouts || []).some(w => (w.entries || []).some(e => (e.sets || []).some(s => s.done && (s.rir != null || s.rpe != null || s.feel)))) },
  { id: 'five', week: 3, icon: 'arrowUp', title: 'Reach 5 workouts', tip: 'Now you know the exercises: if you finish all your repetitions comfortably, go up by the smallest step.', done: sessions(5) },
  { id: 'again', week: 3, icon: 'chartLine', title: 'Weigh yourself again', tip: 'The same time and conditions as the first. One figure says little; the trend is what counts.', when: S => uxOn(S, 'bodyweight'),
    done: S => { const b = orderedBodyWeightSeries(S); return b.length > 1 && noon(b.at(-1).d) - noon(b[0].d) >= 7 * DAY } },
  { id: 'eight', week: 4, icon: 'trophy', title: 'Reach 8 workouts', tip: 'Eight sessions in a month is two a week: enough to notice the change. After this, ask your trainer to look at your plan.', done: sessions(8) },
]

/** null when it does not apply: staff, an account that is not new, or put away. Finished, it stays until the member closes it (a week at most after day 30). */
export function firstDays(S, user, today) {
  if (!S || !user?.created || user.admin || user.trainer || S.firstDays?.hidden) return null
  const day = Math.round((noon(today) - noon(user.created)) / DAY) + 1
  const steps = STEPS.filter(s => !s.when || s.when(S)).map(({ done, when: _when, ...s }) => ({ ...s, done: !!done(S) }))
  const finished = steps.every(s => s.done)
  // Someone who already trained before joining (imported history, an old profile) does not need to be taught to start.
  const before = (S.workouts || []).filter(w => w.d < user.created.slice(0, 10)).length
  if (day < 1 || before >= 8 || day > FIRST_DAYS + (finished ? 7 : 0)) return null
  return { day: Math.min(day, FIRST_DAYS), week: Math.min(4, Math.ceil(day / 7)), steps, doneCount: steps.filter(s => s.done).length, next: steps.find(s => !s.done) || null, finished }
}
