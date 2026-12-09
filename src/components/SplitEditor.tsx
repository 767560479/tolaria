import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import type { EditorProps } from './Editor'
import { EditorTabBar } from './EditorTabBar'
import { Button } from './ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { ResizeHandle } from './ResizeHandle'
import { createSplitState, reduceSplitState, type PaneId, type SplitAction } from './editorSplitState'
import { notePathsMatch } from '../utils/notePathIdentity'
import { translate } from '../lib/i18n'
import { CONFIRMED_NOTE_RENAME_EVENT, renameBelongsToVaults, type ConfirmedNoteRename } from '../utils/confirmedNoteRename'
import { trackEvent } from '../lib/telemetry'
import { ArrowsIn, ArrowsOut, Columns, SidebarSimple, Square } from '@phosphor-icons/react'

type PaneRefs = Required<Pick<EditorProps, 'rawToggleRef' | 'diffToggleRef' | 'findInNoteRef' | 'tableOfContentsToggleRef' | 'pdfExportRef' | 'turnCurrentBlockIntoRef' | 'flushPendingEditorContentRef' | 'flushPendingRawContentRef'>>
export interface PaneOptions { modeScopeKey?: string; editorRootRef?: React.RefObject<HTMLDivElement | null>; focusEligible?: boolean }
function createPaneRefs(): PaneRefs {
  return { rawToggleRef: { current: () => {} }, diffToggleRef: { current: () => {} }, findInNoteRef: { current: null }, tableOfContentsToggleRef: { current: () => {} }, pdfExportRef: { current: null }, turnCurrentBlockIntoRef: { current: null }, flushPendingEditorContentRef: { current: null }, flushPendingRawContentRef: { current: null } }
}
function useCommandDelegates(props: EditorProps, refs: [PaneRefs, PaneRefs], focused: React.RefObject<PaneId>) {
  const { rawToggleRef, diffToggleRef, tableOfContentsToggleRef, findInNoteRef, pdfExportRef, turnCurrentBlockIntoRef, flushPendingEditorContentRef, flushPendingRawContentRef } = props
  useLayoutEffect(() => {
    const commands = {
      rawToggleRef: () => refs[focused.current].rawToggleRef.current(),
      diffToggleRef: () => refs[focused.current].diffToggleRef.current(),
      tableOfContentsToggleRef: () => refs[focused.current].tableOfContentsToggleRef.current(),
      findInNoteRef: (options?: { replace?: boolean }) => refs[focused.current].findInNoteRef.current?.(options),
      pdfExportRef: (source?: Parameters<NonNullable<PaneRefs['pdfExportRef']['current']>>[0]) => refs[focused.current].pdfExportRef.current?.(source),
      turnCurrentBlockIntoRef: (target: Parameters<NonNullable<PaneRefs['turnCurrentBlockIntoRef']['current']>>[0]) => refs[focused.current].turnCurrentBlockIntoRef.current?.(target),
      flushPendingEditorContentRef: (path: string) => refs.forEach(ref => ref.flushPendingEditorContentRef.current?.(path)),
      flushPendingRawContentRef: (path: string) => refs.forEach(ref => ref.flushPendingRawContentRef.current?.(path)),
    }
    if (rawToggleRef) rawToggleRef.current = commands.rawToggleRef
    if (diffToggleRef) diffToggleRef.current = commands.diffToggleRef
    if (tableOfContentsToggleRef) tableOfContentsToggleRef.current = commands.tableOfContentsToggleRef
    if (findInNoteRef) findInNoteRef.current = commands.findInNoteRef
    if (pdfExportRef) pdfExportRef.current = commands.pdfExportRef
    if (turnCurrentBlockIntoRef) turnCurrentBlockIntoRef.current = commands.turnCurrentBlockIntoRef
    if (flushPendingEditorContentRef) flushPendingEditorContentRef.current = commands.flushPendingEditorContentRef
    if (flushPendingRawContentRef) flushPendingRawContentRef.current = commands.flushPendingRawContentRef
    return () => {
      if (rawToggleRef?.current === commands.rawToggleRef) rawToggleRef.current = () => {}
      if (diffToggleRef?.current === commands.diffToggleRef) diffToggleRef.current = () => {}
      if (tableOfContentsToggleRef?.current === commands.tableOfContentsToggleRef) tableOfContentsToggleRef.current = () => {}
      if (findInNoteRef?.current === commands.findInNoteRef) findInNoteRef.current = null
      if (pdfExportRef?.current === commands.pdfExportRef) pdfExportRef.current = null
      if (turnCurrentBlockIntoRef?.current === commands.turnCurrentBlockIntoRef) turnCurrentBlockIntoRef.current = null
      if (flushPendingEditorContentRef?.current === commands.flushPendingEditorContentRef) flushPendingEditorContentRef.current = null
      if (flushPendingRawContentRef?.current === commands.flushPendingRawContentRef) flushPendingRawContentRef.current = null
    }
  }, [rawToggleRef, diffToggleRef, tableOfContentsToggleRef, findInNoteRef, pdfExportRef, turnCurrentBlockIntoRef, flushPendingEditorContentRef, flushPendingRawContentRef, refs, focused])
}
export function SplitEditor({ props, PaneComponent }: { props: EditorProps; PaneComponent: ComponentType<EditorProps & PaneOptions> }) {
  const { activeTabPath, onSwitchTab } = props
  const scope = [...(props.vaultPaths ?? [props.vaultPath ?? ''])].sort().join('\n')
  const [state, setState] = useState(() => createSplitState(props.activeTabPath, scope))
  const stateRef = useRef(state)
  const focused = useRef<PaneId>(0)
  const renamedPaths = useRef(new Map<string, string>())
  const pendingRenameTargets = useRef(new Set<string>())
  const [refs] = useState<[PaneRefs, PaneRefs]>(() => [createPaneRefs(), createPaneRefs()])
  const rootA = useRef<HTMLDivElement>(null)
  const rootB = useRef<HTMLDivElement>(null)
  const [focusScope, setFocusScope] = useState<string | null>(null)
  const writingFocus = focusScope === scope
  const toggleFocus = () => {
    setFocusScope(writingFocus ? null : scope)
    trackEvent('editor_writing_focus_toggled', { enabled: writingFocus ? 0 : 1 })
  }
  const [width, setWidth] = useState(50)
  const [scopedModes, setScopedModes] = useState(false)
  const flush = useCallback(() => {
    for (const pane of [0, 1] as const) {
      const path = stateRef.current.paths[pane]
      if (!path) continue
      refs[pane].flushPendingEditorContentRef.current?.(path)
      refs[pane].flushPendingRawContentRef.current?.(path)
    }
  }, [refs])
  const apply = useCallback((action: SplitAction, notify = true) => {
    if (action.type === 'split') setScopedModes(true)
    const next = reduceSplitState(stateRef.current, action)
    if (next.scope === stateRef.current.scope && next.focused === stateRef.current.focused && next.paths.every((path, index) => path === stateRef.current.paths[index])) return
    if (next.scope === stateRef.current.scope) flush()
    stateRef.current = next
    focused.current = next.focused
    setState(next)
    const path = next.paths[next.focused]
    if (notify && path && !notePathsMatch(path, activeTabPath)) onSwitchTab?.(path)
  }, [flush, activeTabPath, onSwitchTab])
  useCommandDelegates(props, refs, focused)
  useEffect(() => {
    const handleRename = (event: Event) => {
      const detail = (event as CustomEvent<ConfirmedNoteRename>).detail
      if (!detail || stateRef.current.scope !== scope || !renameBelongsToVaults(detail, scope.split('\n'))) return
      for (const [oldPath, newPath] of renamedPaths.current) {
        if (notePathsMatch(newPath, detail.oldPath)) renamedPaths.current.set(oldPath, detail.newPath)
      }
      renamedPaths.current.set(detail.oldPath, detail.newPath)
      for (const path of pendingRenameTargets.current) {
        if (notePathsMatch(path, detail.oldPath)) pendingRenameTargets.current.delete(path)
      }
      pendingRenameTargets.current.add(detail.newPath)
      apply({ type: 'rename', oldPath: detail.oldPath, newPath: detail.newPath }, false)
    }
    window.addEventListener(CONFIRMED_NOTE_RENAME_EVENT, handleRename)
    return () => window.removeEventListener(CONFIRMED_NOTE_RENAME_EVENT, handleRename)
  }, [scope, apply])
  useEffect(() => {
    let canceled = false
    queueMicrotask(() => {
      if (canceled) return
    if (scope !== stateRef.current.scope) {
      renamedPaths.current.clear()
      pendingRenameTargets.current.clear()
      apply({ type: 'reconcile', scope, paths: props.tabs.map(tab => tab.entry.path), active: props.activeTabPath }, false)
      return
    }
    for (const [oldPath, target] of renamedPaths.current) {
      const targetConfirmed = props.tabs.some(tab => notePathsMatch(tab.entry.path, target))
      const oldPathPresent = props.tabs.some(tab => notePathsMatch(tab.entry.path, oldPath))
      if (targetConfirmed && !oldPathPresent && !notePathsMatch(props.activeTabPath, oldPath)) renamedPaths.current.delete(oldPath)
    }
    const resolvedActivePath = props.activeTabPath ? renamedPaths.current.get(props.activeTabPath) ?? props.activeTabPath : null
    if (resolvedActivePath && !notePathsMatch(resolvedActivePath, stateRef.current.paths[focused.current])) {
      apply({ type: 'open', path: resolvedActivePath }, false)
    }
    if (!props.isVaultLoading && (!props.activeTabPath || props.tabs.some(tab => notePathsMatch(tab.entry.path, props.activeTabPath)))) {
      for (const target of pendingRenameTargets.current) {
        if (props.tabs.some(tab => notePathsMatch(tab.entry.path, target))) pendingRenameTargets.current.delete(target)
      }
      apply({ type: 'reconcile', scope, paths: [...props.tabs.map(tab => tab.entry.path), ...pendingRenameTargets.current], active: resolvedActivePath }, false)
    }
    })
    return () => { canceled = true }
  }, [props.activeTabPath, props.tabs, props.isVaultLoading, scope, apply])
  const split = state.paths.every(Boolean)
  const label = (key: 'choose' | 'close') => translate(props.locale ?? 'en', `editor.split.${key}`)
  const candidates = props.tabs.filter(tab => tab.entry.fileKind !== 'binary' && !/\.(?:csv|tsv|xlsx?)$/i.test(tab.entry.path) && !state.paths.some(path => notePathsMatch(path, tab.entry.path)))
  return <div className="editor flex min-h-0 flex-1 flex-col overflow-hidden" data-writing-focus={writingFocus || undefined} onKeyDown={event => {
    if (writingFocus && event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing && !(event.target instanceof Element && event.target.closest('[role="dialog"], [role="alertdialog"]'))) {
      event.preventDefault()
      toggleFocus()
    }
  }}>
    <EditorTabBar tabs={props.tabs} activeTabPath={props.activeTabPath} dirtyPaths={props.unsavedPaths} onSelectTab={path => apply({ type: 'open', path })} onCloseTab={path => { flush(); props.onCloseTab?.(path) }} onCloseOtherTabs={path => { flush(); props.onCloseOtherTabs?.(path) }} onCloseAllTabs={() => { flush(); props.onCloseAllTabs?.() }} locale={props.locale} actions={<>
      {props.leftPanelsCollapsed && props.onExpandSidebar && (
        <Button variant="ghost" size="icon-xs" className="h-7 w-7 text-muted-foreground" aria-label={translate(props.locale ?? 'en', 'sidebar.action.expand')} title={translate(props.locale ?? 'en', 'sidebar.action.expand')} onClick={props.onExpandSidebar} data-no-drag><SidebarSimple size={16} /></Button>
      )}
      <Button variant="ghost" size="icon-xs" className="h-7 w-7 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground" aria-label={translate(props.locale ?? 'en', writingFocus ? 'editor.focus.exit' : 'editor.focus.enter')} title={translate(props.locale ?? 'en', writingFocus ? 'editor.focus.exit' : 'editor.focus.enter')} aria-pressed={writingFocus} onClick={toggleFocus}>{writingFocus ? <ArrowsIn size={16} /> : <ArrowsOut size={16} />}</Button>
      {split ? <Button variant="ghost" size="icon-xs" className="h-7 w-7 text-muted-foreground" aria-label={label('close')} title={label('close')} onClick={() => { apply({ type: 'collapse' }); trackEvent('editor_split_closed') }}><Square size={16} /></Button> : <Select value="" onValueChange={path => { apply({ type: 'split', path }); trackEvent('editor_split_opened') }} disabled={!state.paths[state.focused] || candidates.length === 0}>
        <SelectTrigger className="h-7 w-7 justify-center border-0 p-0 text-muted-foreground shadow-none hover:bg-accent [&>svg:last-child]:hidden" aria-label={label('choose')} title={label('choose')}><Columns size={16} /><span className="sr-only"><SelectValue placeholder={label('choose')} /></span></SelectTrigger>
        <SelectContent>{candidates.map(tab => <SelectItem key={tab.entry.path} value={tab.entry.path}>{tab.entry.title}</SelectItem>)}</SelectContent>
      </Select>}
    </>} />
    <div className="flex min-h-0 flex-1">
      {([0, 1] as const).map(pane => <div key={`${scope}:${pane}`} ref={pane === 0 ? rootA : rootB} data-editor-pane="true" className="flex min-h-0 min-w-0" style={{ display: state.paths[pane] || (!state.paths[0] && !state.paths[1] && pane === 0) ? undefined : 'none', flex: split ? `0 1 ${pane === 0 ? width : 100 - width}%` : '1' }} onFocusCapture={() => { if (focused.current !== pane) apply({ type: 'focus', pane }) }} onPointerDownCapture={() => { if (focused.current !== pane) apply({ type: 'focus', pane }) }}>
        {state.scope === scope && (state.paths[pane] || (!state.paths[0] && !state.paths[1] && pane === 0)) && <PaneComponent {...{ ...props, ...refs[pane], activeTabPath: state.paths[pane], isConflicted: state.focused === pane && notePathsMatch(state.paths[pane], props.activeTabPath) && props.isConflicted === true, modeScopeKey: scopedModes ? `${scope}:${pane}` : undefined, editorRootRef: pane === 0 ? rootA : rootB, focusEligible: state.focused === pane, onSwitchTab: undefined, onCloseTab: undefined, showAIChat: false, aiWorkspaceSurface: undefined, inspectorCollapsed: state.focused !== pane || props.inspectorCollapsed, pendingCommitDiffRequest: state.focused === pane && notePathsMatch(state.paths[pane], props.pendingCommitDiffRequest?.path) ? props.pendingCommitDiffRequest : null }} />}
        {split && pane === 0 && <ResizeHandle onResize={delta => setWidth(current => Math.max(20, Math.min(80, current + delta / Math.max(rootA.current?.parentElement?.clientWidth ?? 1, 1) * 100)))} />}
      </div>)}
      <div data-editor-auxiliary className="contents">{props.showAIChat && props.aiWorkspaceSurface}</div>
    </div>
  </div>
}
