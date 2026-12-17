// A workout can remain in history and attendance/program counts while being excluded from
// performance-derived guidance. This is an additive field on the existing workout record.
export const countsForProgression = workout => workout != null && workout.excludeFromProgression !== true
export const progressionWorkouts = workouts => (Array.isArray(workouts) ? workouts : []).filter(countsForProgression)
// A place without enough weight (a hotel with dumbbells up to 12 kg) marks the entry with `cap: { from, to }`: the plan's load and the one the place gave.
export const placeLimited = entry => entry?.cap?.from > entry?.cap?.to && !(entry.sets || []).some(s => s?.done && s.w >= entry.cap.from)
/** One exercise's exposures ({ d, entry }) for reviews without a place of reference: a limited one is left out when a normal one is within 30 days of it. */
export function withoutPlaceLimited(list) {
  const normal = list.filter(x => !placeLimited(x.entry)).map(x => Date.parse(x.d))
  return list.filter(x => !placeLimited(x.entry) || !normal.some(t => Math.abs(t - Date.parse(x.d)) <= 30 * 86400000))
}
