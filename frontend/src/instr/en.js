// The original English steps, read from the catalogue. In the built app vite.config.js (exerciseSteps) moves them out of the catalogue into this file's chunk,
// so the app does not download them before its first screen.
import { EXDB } from '../lib/exercises-data.js'
export default Object.fromEntries(EXDB.map(e => [e.id, e.st]))
