import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const workflow = readFileSync('.github/workflows/release.yml', 'utf8')

test('release supports explicitly requested manual builds', () => {
  assert.match(workflow, /^on:\s*\n\s+workflow_dispatch:\s*$/m)
})

test('release tags identify the commit used to build the Windows installer', () => {
  const publisher = workflow.split('      - name: Publish GitHub Release')[1]
  assert.ok(publisher, 'The Windows release publisher must be present')
  assert.match(publisher, /^[ \t]+target_commitish:\s*\$\{\{\s*github\.sha\s*\}\}\s*$/m)
})

test('third-party release actions use immutable commit revisions', () => {
  for (const [, action, revision] of workflow.matchAll(/^\s+uses:\s+([^@\s]+)@([^\s]+)/gm)) {
    if (action.startsWith('actions/')) continue
    assert.match(revision, /^[a-f\d]{40}$/i, `${action} must be pinned to a commit`)
  }
})
