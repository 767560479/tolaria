import { notePathsMatch } from '../utils/notePathIdentity'
export type PaneId = 0 | 1
export interface SplitState { paths: [string | null, string | null]; focused: PaneId; scope: string }
export type SplitAction = { type: 'rename'; oldPath: string; newPath: string } | { type: 'open' | 'split'; path: string } | { type: 'focus'; pane: PaneId } | { type: 'collapse' } | { type: 'reconcile'; paths: string[]; active: string | null; scope: string }
export function createSplitState(path: string | null, scope: string): SplitState {
  return { paths: [path, null], focused: 0, scope }
}
export function reduceSplitState(state: SplitState, action: SplitAction): SplitState {
  const paths: SplitState['paths'] = [...state.paths]
  if (action.type === 'rename') {
    const owner = paths.findIndex(path => notePathsMatch(path, action.oldPath))
    if (owner < 0) return state
    const pane: PaneId = owner === 0 ? 0 : 1
    const other: PaneId = pane === 0 ? 1 : 0
    const collision = notePathsMatch(paths[other], action.newPath)
    paths[pane] = action.newPath
    if (collision) paths[other] = null
    return { ...state, paths, focused: collision ? pane : state.focused }
  }
  if (action.type === 'focus') return paths[action.pane] ? { ...state, focused: action.pane } : state
  if (action.type === 'collapse') {
    paths[state.focused === 0 ? 1 : 0] = null
    return { ...state, paths }
  }
  if (action.type === 'reconcile') {
    if (action.scope !== state.scope) return createSplitState(action.active, action.scope)
    for (const pane of [0, 1] as const) {
      if (paths[pane] && !action.paths.some(path => notePathsMatch(path, paths[pane]))) paths[pane] = null
    }
    const focused = paths[state.focused] ? state.focused : paths[0] ? 0 : 1
    return { ...state, paths, focused }
  }
  const existing = paths.findIndex(path => notePathsMatch(path, action.path))
  if (existing !== -1) return { ...state, focused: existing === 0 ? 0 : 1 }
  const focused = action.type === 'split' ? (state.focused === 0 ? 1 : 0) : state.focused
  paths[focused] = action.path
  return { ...state, paths, focused }
}
