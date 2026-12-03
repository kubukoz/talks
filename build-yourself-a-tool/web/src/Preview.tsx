import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { z } from 'zod'
import { previewApi } from './api'
import { bffGet } from './bff/client'
import { CraftHistory } from './CraftHistory'
import { DiffCells } from './Diff'
import {
  ExperimentSchema,
  PlaylistIdSchema,
  type PlaylistId,
  GenderSchema,
  RuleSetSchema,
  UnexpectedResponseError,
  type CountryCode,
  type Experiment,
  type GenerationStep,
  type Rule,
  type RuleSet,
  type RuleEvaluation,
  type ItemId,
  ItemIdSchema,
  type ItemKind,
  ItemKindSchema,
  type ItemPredicate,
  type ItemRef,
  PreviewInputSchema,
  PreviewOutputSchema,
  type PreviewInput,
  type PreviewOutput,
  type PlaylistItem,
} from './generated'
import { ItemRow, itemTitle } from './ItemRow'
import { PreviewedItem } from './PreviewedItem'

const defaultLength = 10

type PredicateKind = 'kind' | 'speakerCountry' | 'speakerGender' | 'hasTag' | 'conference' | 'maxDurationSeconds' | 'speaker' | 'author'

const predicateKinds: Record<PredicateKind, { label: string; defaultValue: string }> = {
  kind: { label: 'Kind', defaultValue: 'ad' },
  speakerCountry: { label: 'Speaker country', defaultValue: 'PL' },
  speakerGender: { label: 'Speaker gender', defaultValue: 'female' },
  hasTag: { label: 'Tag', defaultValue: 'ai' },
  conference: { label: 'Conference', defaultValue: 'Scalar 2026' },
  maxDurationSeconds: { label: 'Max duration (min)', defaultValue: '30' },
  speaker: { label: 'Speaker', defaultValue: 'Mateusz Kubuszok' },
  author: { label: 'Author', defaultValue: 'kubuszok' },
}

const predicateKind = (predicate: ItemPredicate): PredicateKind => Object.keys(predicate)[0] as PredicateKind

const predicateValue = (predicate: ItemPredicate): string =>
  'maxDurationSeconds' in predicate ? String(predicate.maxDurationSeconds / 60) : String(Object.values(predicate)[0])

const makePredicate = (kind: PredicateKind, value: string): ItemPredicate => {
  switch (kind) {
    case 'kind':
      return { kind: ItemKindSchema.catch('ad').parse(value) }
    case 'speakerCountry':
      return { speakerCountry: value.toUpperCase() as CountryCode }
    case 'speakerGender':
      return { speakerGender: value }
    case 'hasTag':
      return { hasTag: value }
    case 'conference':
      return { conference: value }
    case 'maxDurationSeconds':
      return { maxDurationSeconds: Math.round((Number(value) || 0) * 60) }
    case 'speaker':
      return { speaker: value }
    case 'author':
      return { author: value }
  }
}

const describePredicate = (predicate: ItemPredicate) => {
  if ('kind' in predicate) return predicate.kind === 'ad' ? 'is an ad' : 'is a talk'
  if ('speakerCountry' in predicate) return `has a speaker from ${predicate.speakerCountry}`
  if ('speakerGender' in predicate) return `has a ${predicate.speakerGender} speaker`
  if ('hasTag' in predicate) return `is tagged "${predicate.hasTag}"`
  if ('conference' in predicate) return `is from ${predicate.conference}`
  if ('speaker' in predicate) return `has ${predicate.speaker} as a speaker`
  if ('author' in predicate) return `is by ${predicate.author}`
  return `is at most ${predicate.maxDurationSeconds / 60} min`
}

type RuleKind = 'noRepeats' | 'require' | 'spacing' | 'conditional' | 'halt' | 'allowAll' | 'onlyAfter' | 'atLeastOneIn' | 'differentSpeakers'

const ruleKinds: Record<RuleKind, string> = {
  noRepeats: 'No repeats',
  require: 'Require',
  spacing: 'Spacing',
  conditional: 'If / then',
  halt: 'Halt',
  allowAll: 'Allow all',
  onlyAfter: 'Only after',
  atLeastOneIn: 'At least one in',
  differentSpeakers: 'Different speakers',
}

const ruleKind = (rule: Rule): RuleKind => Object.keys(rule)[0] as RuleKind

const describeRules = (rules: Rule[]) =>
  rules.map((rule, i) => (
    <Fragment key={i}>
      {i > 0 && ', '}
      {describeRule(rule)}
    </Fragment>
  ))

const describeRule = (rule: Rule): ReactNode => {
  const description =
    'noRepeats' in rule ? (
      'No repeats'
    ) : 'differentSpeakers' in rule ? (
      'No speaker twice in a row'
    ) : 'require' in rule ? (
      <>
        Every item <span className="predicate">{describePredicate(rule.require.item)}</span>
      </>
    ) : 'onlyAfter' in rule ? (
      <>
        No item that <span className="predicate">{describePredicate(rule.onlyAfter.item)}</span> until an item that{' '}
        <span className="predicate">{describePredicate(rule.onlyAfter.after)}</span> has played
      </>
    ) : 'atLeastOneIn' in rule ? (
      <>
        At least one in every {rule.atLeastOneIn.n}: item that <span className="predicate">{describePredicate(rule.atLeastOneIn.item)}</span>
      </>
    ) : 'halt' in rule ? (
      'Halt'
    ) : 'allowAll' in rule ? (
      'Allow all'
    ) : 'conditional' in rule ? (
      <>
        If the previous item <span className="predicate">{describePredicate(rule.conditional.previous)}</span>: {describeRules(rule.conditional.matched)}; otherwise:{' '}
        {describeRules(rule.conditional.otherwise)}
      </>
    ) : (
      <>
        Exactly {rule.spacing.n} apart
        {rule.spacing.offset !== undefined && `, first at position ${rule.spacing.offset}`}: item that <span className="predicate">{describePredicate(rule.spacing.item)}</span>
      </>
    )
  return (
    <>
      {description}
      {isSkippable(rule) && ' (skippable)'}
    </>
  )
}

// Conditionals, halt and allow all never reject anything, so there's nothing to skip.
const canSkip = (rule: Rule) => !('conditional' in rule || 'halt' in rule || 'allowAll' in rule)

const isSkippable = (rule: Rule) =>
  'conditional' in rule || 'halt' in rule || 'allowAll' in rule
    ? false
    : 'noRepeats' in rule
      ? rule.noRepeats.skippable
      : 'differentSpeakers' in rule
        ? rule.differentSpeakers.skippable
        : 'require' in rule
          ? rule.require.skippable
          : 'onlyAfter' in rule
            ? rule.onlyAfter.skippable
            : 'atLeastOneIn' in rule
              ? rule.atLeastOneIn.skippable
              : rule.spacing.skippable

const withSkippable = (rule: Rule, skippable: boolean): Rule =>
  'conditional' in rule || 'halt' in rule || 'allowAll' in rule
    ? rule
    : 'noRepeats' in rule
      ? { noRepeats: { ...rule.noRepeats, skippable } }
      : 'differentSpeakers' in rule
        ? { differentSpeakers: { ...rule.differentSpeakers, skippable } }
        : 'require' in rule
          ? { require: { ...rule.require, skippable } }
          : 'onlyAfter' in rule
            ? { onlyAfter: { ...rule.onlyAfter, skippable } }
            : 'atLeastOneIn' in rule
              ? { atLeastOneIn: { ...rule.atLeastOneIn, skippable } }
              : { spacing: { ...rule.spacing, skippable } }

const newRule = (kind: RuleKind, skippable: boolean): Rule => {
  switch (kind) {
    case 'noRepeats':
      return { noRepeats: { skippable } }
    case 'differentSpeakers':
      return { differentSpeakers: { skippable } }
    case 'require':
      return { require: { skippable, item: { hasTag: 'ai' } } }
    case 'spacing':
      return { spacing: { skippable, n: 3, item: { speakerCountry: 'PL' as CountryCode } } }
    case 'conditional':
      return {
        conditional: {
          previous: { speaker: 'Mateusz Kubuszok' },
          matched: [newRule('require', false), newRule('halt', false)],
          otherwise: [newRule('allowAll', false)],
        },
      }
    case 'halt':
      return { halt: {} }
    case 'allowAll':
      return { allowAll: {} }
    case 'onlyAfter':
      return { onlyAfter: { skippable, after: { speaker: 'Mateusz Kubuszok' }, item: { author: 'kubuszok' } } }
    case 'atLeastOneIn':
      return { atLeastOneIn: { skippable, n: 5, item: { speakerGender: 'female' } } }
  }
}

const positiveInt = (value: string) => Math.max(1, Number(value) || 1)

type RuleField = 'enabled' | 'skippable' | 'n' | 'offset' | 'predicateKind' | 'predicateValue' | 'afterKind' | 'afterValue' | 'matched' | 'otherwise'

// How a rule in one compared config differs from its counterpart in the other.
type RuleDiff = { unmatched: boolean; fields: RuleField[] }

const ruleFieldDiffs = (a: RuleEntry, b: RuleEntry): RuleField[] => {
  const fields: RuleField[] = []
  if (a.enabled !== b.enabled) fields.push('enabled')
  if (isSkippable(a.rule) !== isSkippable(b.rule)) fields.push('skippable')
  if ('spacing' in a.rule && 'spacing' in b.rule && a.rule.spacing.n !== b.rule.spacing.n) fields.push('n')
  if ('atLeastOneIn' in a.rule && 'atLeastOneIn' in b.rule && a.rule.atLeastOneIn.n !== b.rule.atLeastOneIn.n) fields.push('n')
  if ('spacing' in a.rule && 'spacing' in b.rule && a.rule.spacing.offset !== b.rule.spacing.offset) fields.push('offset')
  const comparePredicates = (pa: ItemPredicate | undefined, pb: ItemPredicate | undefined, kind: RuleField, value: RuleField) => {
    if (!pa || !pb) return
    if (predicateKind(pa) !== predicateKind(pb)) fields.push(kind, value)
    else if (predicateValue(pa) !== predicateValue(pb)) fields.push(value)
  }
  comparePredicates(rulePredicate(a.rule), rulePredicate(b.rule), 'predicateKind', 'predicateValue')
  if ('conditional' in a.rule && 'conditional' in b.rule) {
    const [ca, cb] = [a.rule.conditional, b.rule.conditional]
    comparePredicates(ca.previous, cb.previous, 'afterKind', 'afterValue')
    if (canonical(ca.matched) !== canonical(cb.matched)) fields.push('matched')
    if (canonical(ca.otherwise) !== canonical(cb.otherwise)) fields.push('otherwise')
  }
  if ('onlyAfter' in a.rule && 'onlyAfter' in b.rule)
    comparePredicates(a.rule.onlyAfter.after, b.rule.onlyAfter.after, 'afterKind', 'afterValue')
  return fields
}

// Pair up the rules of two configs: only rules of the same type can pair, order is kept, and among
// equally long pairings the one with the most identical pairs wins. Unpaired rules have no counterpart.
const diffRules = (a: RuleEntry[], b: RuleEntry[]): [RuleDiff[], RuleDiff[]] => {
  const score = (x: RuleEntry, y: RuleEntry) =>
    ruleKind(x.rule) !== ruleKind(y.rule) ? 0 : 2 + (ruleFieldDiffs(x, y).length === 0 ? 1 : 0)
  const n = a.length
  const m = b.length
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const s = score(a[i], b[j])
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], s > 0 ? s + best[i + 1][j + 1] : 0)
    }
  const unmatched = (): RuleDiff => ({ unmatched: true, fields: [] })
  const left = a.map(unmatched)
  const right = b.map(unmatched)
  let i = 0
  let j = 0
  while (i < n && j < m) {
    const s = score(a[i], b[j])
    if (s > 0 && best[i][j] === s + best[i + 1][j + 1]) {
      const fields = ruleFieldDiffs(a[i], b[j])
      left[i] = { unmatched: false, fields }
      right[j] = { unmatched: false, fields }
      i++
      j++
    } else if (best[i][j] === best[i + 1][j]) i++
    else j++
  }
  return [left, right]
}

const differs = (diff: RuleDiff | undefined, field: RuleField) => (diff?.fields.includes(field) ? 'differs' : '')

const PredicateEditor = ({
  predicate,
  onChange,
  diff,
  fields = ['predicateKind', 'predicateValue'],
}: {
  predicate: ItemPredicate
  onChange: (predicate: ItemPredicate) => void
  diff: RuleDiff | undefined
  // Which rule fields this editor shows, for highlighting differences between compared configs.
  fields?: [RuleField, RuleField]
}) => (
  <div className="row predicate">
    <span className="label">Item with</span>
    <select
      className={differs(diff, fields[0])}
      value={predicateKind(predicate)}
      onChange={(e) => {
        const kind = e.target.value as PredicateKind
        onChange(makePredicate(kind, predicateKinds[kind].defaultValue))
      }}
    >
      {(Object.keys(predicateKinds) as PredicateKind[]).map((kind) => (
        <option key={kind} value={kind}>
          {predicateKinds[kind].label}
        </option>
      ))}
    </select>
    {'kind' in predicate ? (
      <select
        className={differs(diff, fields[1])}
        value={predicate.kind}
        onChange={(e) => onChange({ kind: e.target.value as ItemKind })}
      >
        {ItemKindSchema.options.map((kind) => (
          <option key={kind} value={kind}>
            {kind}
          </option>
        ))}
      </select>
    ) : (
      <input
        list={predicateKind(predicate) === 'speakerGender' ? 'known-genders' : undefined}
        className={differs(diff, fields[1])}
        type={predicateKind(predicate) === 'maxDurationSeconds' ? 'number' : 'text'}
        value={predicateValue(predicate)}
        onChange={(e) => onChange(makePredicate(predicateKind(predicate), e.target.value))}
      />
    )}
  </div>
)

// The calls behind a preview, in order: Generate first, then each One more.
const exchangesOf = (entries: Entry[]): Exchange[] =>
  entries.reduce<Exchange[]>(
    (exchanges, { exchange }) => (exchanges[exchanges.length - 1] === exchange ? exchanges : [...exchanges, exchange]),
    [],
  )

// Downloads every request and response behind each compared preview as one JSON file.
const SaveButton = ({ panes, seeds, disabled }: { panes: Pane[]; seeds: Seed[]; disabled: boolean }) => {
  const save = () => {
    const playlists = panes.map((pane, i) => ({
      ...(panes.length > 1 ? { config: paneLabel(i) } : {}),
      calls: exchangesOf(pane.entries),
    }))
    const blob = new Blob([JSON.stringify({ playlists }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `playlist-${seeds.join('-')}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <button className="secondary" onClick={save} disabled={disabled} title="Download every request and response behind the playlists as one JSON file">
      Save as JSON
    </button>
  )
}

// Gender is an open enum: any value is allowed, these are just the ones the model names.
const knownGenders = GenderSchema.options[0].options

// Suggestions for the speaker gender input, rendered once per page.
const KnownGenders = () => (
  <datalist id="known-genders">
    {knownGenders.map((gender) => (
      <option key={gender} value={gender} />
    ))}
  </datalist>
)

// Copies a value as pretty-printed JSON, and says so for a moment.
const CopyJsonButton = ({ value }: { value: unknown }) => {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const timeout = setTimeout(() => setState('idle'), 1200)
    return () => clearTimeout(timeout)
  }, [state])

  const copy = () =>
    navigator.clipboard.writeText(JSON.stringify(value, null, 2)).then(
      () => setState('copied'),
      () => setState('failed'),
    )

  const label = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copying failed' : 'Copy as JSON'

  return (
    <button className={`icon copy ${state}`} onClick={copy} title={label} aria-label={label}>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        {state === 'copied' ? (
          <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
        ) : state === 'failed' ? (
          <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
        ) : (
          <>
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" />
          </>
        )}
      </svg>
    </button>
  )
}

type RuleFieldsProps = { rule: Rule; onChange: (rule: Rule) => void; diff: RuleDiff | undefined }

const RuleKindFields = ({ rule, onChange, diff }: RuleFieldsProps) => (
  <>
    <select value={ruleKind(rule)} onChange={(e) => onChange(newRule(e.target.value as RuleKind, isSkippable(rule)))}>
      {(Object.keys(ruleKinds) as RuleKind[]).map((kind) => (
        <option key={kind} value={kind}>
          {ruleKinds[kind]}
        </option>
      ))}
    </select>
    {canSkip(rule) && (
      <label className={`check ${differs(diff, 'skippable')}`}>
        <input type="checkbox" checked={isSkippable(rule)} onChange={(e) => onChange(withSkippable(rule, e.target.checked))} />
        skippable
      </label>
    )}
  </>
)

// The rules in one branch of a conditional.
const BranchEditor = ({
  rules,
  onChange,
  className,
}: {
  rules: Rule[]
  onChange: (rules: Rule[]) => void
  className: string
}) => (
  <div className={`branch ${className}`}>
    {rules.map((rule, i) => {
      const update = (next: Rule) => onChange(rules.map((r, j) => (j === i ? next : r)))
      return (
        <Fragment key={i}>
          {i > 0 && (
            <div className="separator" aria-hidden="true">
              ·
            </div>
          )}
          <div className="row">
            <RuleKindFields rule={rule} onChange={update} diff={undefined} />
            <span className="spacer" />
            <button className="icon" onClick={() => onChange(rules.filter((_, j) => j !== i))} aria-label="Remove">
              ✕
            </button>
          </div>
          <RuleFields rule={rule} onChange={update} diff={undefined} />
        </Fragment>
      )
    })}
    <div className="row">
      <button className="secondary" onClick={() => onChange([...rules, newRule('allowAll', false)])}>
        Add rule
      </button>
    </div>
  </div>
)

const RuleFields = ({ rule, onChange, diff }: RuleFieldsProps) => (
  <>
    {'require' in rule && (
      <>
        <div className="row">
          <span className="hint">Only allow</span>
        </div>
        <PredicateEditor
          predicate={rule.require.item}
          onChange={(item) => onChange({ require: { ...rule.require, item } })}
          diff={diff}
        />
      </>
    )}
    {'spacing' in rule && (
      <>
        <div className="row">
          <span className="hint">Play</span>
        </div>
        <PredicateEditor
          predicate={rule.spacing.item}
          onChange={(item) => onChange({ spacing: { ...rule.spacing, item } })}
          diff={diff}
        />
        <div className="row">
          <span className="hint">exactly every</span>
          <input
            className={differs(diff, 'n')}
            type="number"
            min={1}
            value={rule.spacing.n}
            onChange={(e) => onChange({ spacing: { ...rule.spacing, n: positiveInt(e.target.value) } })}
          />
          <span className="hint">positions</span>
        </div>
        <div className="row">
          <span className="hint">starting at position</span>
          <input
            className={differs(diff, 'offset')}
            type="number"
            min={1}
            placeholder="any"
            title="Empty: the spacing starts once a match has played"
            value={rule.spacing.offset ?? ''}
            onChange={(e) =>
              onChange({
                spacing: { ...rule.spacing, offset: e.target.value === '' ? undefined : positiveInt(e.target.value) },
              })
            }
          />
        </div>
      </>
    )}
    {'atLeastOneIn' in rule && (
      <>
        <div className="row">
          <span className="hint">Among any</span>
          <input
            className={differs(diff, 'n')}
            type="number"
            min={1}
            value={rule.atLeastOneIn.n}
            onChange={(e) => onChange({ atLeastOneIn: { ...rule.atLeastOneIn, n: positiveInt(e.target.value) } })}
          />
          <span className="hint">items of this kind in a row</span>
        </div>
        <div className="row">
          <span className="hint">at least one must be</span>
        </div>
        <PredicateEditor
          predicate={rule.atLeastOneIn.item}
          onChange={(item) => onChange({ atLeastOneIn: { ...rule.atLeastOneIn, item } })}
          diff={diff}
        />
      </>
    )}
    {'conditional' in rule && (
      <>
        <div className="row">
          <span className="hint">If the previous item was</span>
        </div>
        <PredicateEditor
          fields={['afterKind', 'afterValue']}
          predicate={rule.conditional.previous}
          onChange={(previous) => onChange({ conditional: { ...rule.conditional, previous } })}
          diff={diff}
        />
        <div className="row">
          <span className="hint">then</span>
        </div>
        <BranchEditor
          rules={rule.conditional.matched}
          onChange={(matched) => onChange({ conditional: { ...rule.conditional, matched } })}
          className={differs(diff, 'matched')}
        />
        <div className="row">
          <span className="hint">otherwise</span>
        </div>
        <BranchEditor
          rules={rule.conditional.otherwise}
          onChange={(otherwise) => onChange({ conditional: { ...rule.conditional, otherwise } })}
          className={differs(diff, 'otherwise')}
        />
      </>
    )}
    {'onlyAfter' in rule && (
      <>
        <div className="row">
          <span className="hint">Only allow</span>
        </div>
        <PredicateEditor
          predicate={rule.onlyAfter.item}
          onChange={(item) => onChange({ onlyAfter: { ...rule.onlyAfter, item } })}
          diff={diff}
        />
        <div className="row">
          <span className="hint">after</span>
        </div>
        <PredicateEditor
          fields={['afterKind', 'afterValue']}
          predicate={rule.onlyAfter.after}
          onChange={(after) => onChange({ onlyAfter: { ...rule.onlyAfter, after } })}
          diff={diff}
        />
      </>
    )}
  </>
)

const RuleEditor = ({
  rule,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  onHover,
  hovered,
  enabled,
  onToggle,
  diff,
  stats,
}: {
  rule: Rule
  enabled: boolean
  // From the current preview; undefined when this rule wasn't evaluated there.
  stats: RuleStats | undefined
  // How this rule differs from its counterpart in the other compared config, if comparing.
  diff: RuleDiff | undefined
  onToggle: (enabled: boolean) => void
  onChange: (rule: Rule) => void
  onRemove: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  onHover: (rule: Rule | undefined) => void
  hovered: boolean
}) => (
  <li
    className={`rule ${hovered ? 'hovered' : ''} ${enabled ? '' : 'disabled'} ${diff?.unmatched ? 'unmatched' : ''}`}
    title={diff?.unmatched ? 'No counterpart in the other config' : undefined}
    onMouseEnter={() => onHover(rule)}
    onMouseLeave={() => onHover(undefined)}
  >
    <div className="rule-name">{describeRule(rule)}</div>
    {stats && (
      <div
        className={`rule-stats ${stats.skipped > 0 ? 'skipped' : ''}`}
        title="Across the steps in the current preview that evaluated this rule"
      >
        skipped {stats.skipped} of {stats.evaluated}
      </div>
    )}
    <div className="row">
      <input
        type="checkbox"
        className={`toggle ${differs(diff, 'enabled')}`}
        checked={enabled}
        onChange={(e) => onToggle(e.target.checked)}
        title={enabled ? 'Disable rule' : 'Enable rule'}
        aria-label="Enabled"
      />
      <RuleKindFields rule={rule} onChange={onChange} diff={diff} />
      <span className="spacer" />
      <CopyJsonButton value={rule} />
    </div>
    <div className="row">
      <span className="spacer" />
      <button className="icon" onClick={onMoveUp} disabled={!onMoveUp} aria-label="Move up">
        ↑
      </button>
      <button className="icon" onClick={onMoveDown} disabled={!onMoveDown} aria-label="Move down">
        ↓
      </button>
      <button className="icon" onClick={onRemove} aria-label="Remove">
        ✕
      </button>
    </div>
    <RuleFields rule={rule} onChange={onChange} diff={diff} />
  </li>
)

const formatNanos = (nanos: number) => {
  if (nanos < 1_000) return `${nanos} ns`
  if (nanos < 1_000_000) return `${(nanos / 1_000).toFixed(1)} µs`
  return `${(nanos / 1_000_000).toFixed(2)} ms`
}

const EvaluationRow = ({
  evaluation,
  onHover,
  hovered,
  mismatch,
}: {
  evaluation: RuleEvaluation
  onHover: (rule: Rule | undefined) => void
  hovered: boolean
  mismatch: boolean
}) => (
  <>
  <tr
    className={`${hovered ? 'hovered' : ''} ${mismatch ? 'mismatch' : ''}`}
    onMouseEnter={() => onHover(evaluation.rule)} onMouseLeave={() => onHover(undefined)}>
    <td>
      {describeRule(evaluation.rule)}
      <span className="attributes" title="What this rule looked at in each candidate">
        {evaluation.attributes.map((attribute) => (
          <span key={attribute} className="attribute">
            {attribute}
          </span>
        ))}
      </span>
    </td>
    <td>
      <span className={`outcome ${evaluation.outcome.toLowerCase()}`}>{evaluation.outcome.toLowerCase()}</span>
    </td>
    <td className="number">
      {evaluation.matchedBefore} → {evaluation.matchedAfter}
    </td>
    <td className="number">
      {evaluation.rejected.length === 0 ? (
        0
      ) : (
        <details>
          <summary>{evaluation.rejected.length}</summary>
          <ul>
            {evaluation.rejected.map((item) => (
              <li key={item.id}>
                <PreviewedItem item={item} highlight={rulePredicate(evaluation.rule)} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </td>
    <td className="number">{formatNanos(evaluation.durationNanos)}</td>
  </tr>
  {(evaluation.logs.length > 0 || Object.keys(evaluation.context).length > 0) && (
    <tr
      className={`logs ${hovered ? 'hovered' : ''}`}
      onMouseEnter={() => onHover(evaluation.rule)}
      onMouseLeave={() => onHover(undefined)}
    >
      <td colSpan={5}>
        <dl>
          {Object.entries(evaluation.context).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{JSON.stringify(value)}</dd>
            </div>
          ))}
        </dl>
        <ul>
          {evaluation.logs.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </td>
    </tr>
  )}
  </>
)

// A 64-bit integer, which a JS number can't always hold exactly: kept as decimal text.
export type Seed = string

// One preview call as sent and as received. Every step a call produced points to the same object.
type Exchange = { request: PreviewInput; response: PreviewOutput }

type Entry = { step: GenerationStep; seed: Seed; exchange: Exchange }

const itemKinds = ItemKindSchema.options

const ruleSetLabels: Record<ItemKind, string> = { talk: 'Talk rules', ad: 'Ad rules' }

// Where each kind's rules live in a RuleSet (and in the URL).
const ruleSetKeys: Record<ItemKind, keyof RuleSet> = { talk: 'talks', ad: 'ads' }

// A rule is identified by its content within its rule set: the same rule can appear in both sets.
type Hovered = { kind: ItemKind; rule: Rule }

const canonicalCache = new WeakMap<object, string>()

// Key-order-independent JSON. Rules and trace values are never mutated, so each object's result is cached:
// hovering compares the same rules over and over.
const canonical = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const cached = canonicalCache.get(value)
  if (cached !== undefined) return cached
  const result = JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )
  canonicalCache.set(value, result)
  return result
}

const sameHovered = (a: Hovered, b: Hovered) => a.kind === b.kind && canonical(a.rule) === canonical(b.rule)

// How often each rule was evaluated, and skipped, across a preview's steps. Keyed by kind, then by canonical rule.
type RuleStats = { evaluated: number; skipped: number }

const ruleStatsOf = (entries: Entry[]): Record<ItemKind, Map<string, RuleStats>> => {
  const stats: Record<ItemKind, Map<string, RuleStats>> = { talk: new Map(), ad: new Map() }
  for (const { step } of entries)
    for (const evaluation of step.evaluations)
      for (const { rule, outcome } of evaluation.rules) {
        const byRule = stats[evaluation.kind]
        const key = canonical(rule)
        const current = byRule.get(key) ?? { evaluated: 0, skipped: 0 }
        byRule.set(key, {
          evaluated: current.evaluated + 1,
          skipped: current.skipped + (outcome === 'SKIPPED' ? 1 : 0),
        })
      }
  return stats
}

const isHovered = (kind: ItemKind, rule: Rule, hovered: Hovered | undefined) =>
  hovered !== undefined && sameHovered(hovered, { kind, rule })

// Hover state that skips the brief "nothing hovered" between leaving one element and entering the next (so moving
// along a list is one update, not two), and ignores updates that change nothing. `same` must be a stable function.
const useHover = <A,>(same: (a: A, b: A) => boolean) => {
  const [value, setValue] = useState<A>()
  const pendingClear = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      if (pendingClear.current !== undefined) cancelAnimationFrame(pendingClear.current)
    },
    [],
  )

  const set = useCallback(
    (next: A | undefined) => {
      if (pendingClear.current !== undefined) cancelAnimationFrame(pendingClear.current)
      pendingClear.current = undefined
      if (next === undefined)
        pendingClear.current = requestAnimationFrame(() => {
          pendingClear.current = undefined
          setValue(undefined)
        })
      else setValue((current) => (current !== undefined && same(current, next) ? current : next))
    },
    [same],
  )

  return [value, set] as const
}

const samePosition = (a: number, b: number) => a === b

const rulePredicate = (rule: Rule): ItemPredicate | undefined =>
  'require' in rule
    ? rule.require.item
    : 'spacing' in rule
      ? rule.spacing.item
        : 'onlyAfter' in rule
          ? rule.onlyAfter.item
        : 'atLeastOneIn' in rule
          ? rule.atLeastOneIn.item
        : undefined

const highlightFor = (step: GenerationStep, hovered: Hovered | undefined) => {
  if (!hovered || !step.item) return { className: '' }
  const { kind, rule } = hovered
  const key = canonical(rule)
  const evaluation = step.evaluations.find((e) => e.kind === kind)?.rules.find((e) => canonical(e.rule) === key)
  if (!evaluation) return { className: '' }
  const itemId = step.item.id
  return {
    className: evaluation.rejected.some((item) => item.id === itemId) ? 'rejected' : 'matched',
    predicate: evaluation.satisfiesPredicate ? rulePredicate(rule) : undefined,
  }
}

type MismatchLocation = { position: number; kind: ItemKind | undefined; ruleIndex: number | undefined }

type Diff = { what: string; a: string; b: string; json: boolean }

type Mismatch = MismatchLocation & {
  ruleA: Rule | undefined
  ruleB: Rule | undefined
  diffs: Diff[]
  // The first position where the generated items differ, if they do at all (otherwise only the trace differs).
  resultPosition: number | undefined
}

const firstResultMismatch = (a: Entry[], b: Entry[]): number | undefined => {
  for (let k = 0; k < Math.max(a.length, b.length); k++) {
    const [sa, sb] = [a[k]?.step, b[k]?.step]
    if (!sa || !sb || (sa.item?.id ?? null) !== (sb.item?.id ?? null)) return (sa ?? sb)!.position
  }
  return undefined
}

const titles = (items: ItemRef[]) => items.map((item) => item.title).join('\n')

// Deterministic parts of a rule evaluation, in the order the engine produces them. Timings are left out.
const evaluationFields: [string, (evaluation: RuleEvaluation) => string][] = [
  ['candidates before', (e) => String(e.matchedBefore)],
  ['context', (e) => JSON.stringify(JSON.parse(canonical(e.context)), null, 2)],
  ['logs', (e) => e.logs.join('\n')],
  ['outcome', (e) => e.outcome.toLowerCase()],
  ['rejected', (e) => titles(e.rejected)],
  ['candidates after', (e) => String(e.matchedAfter)],
  ['satisfies predicate', (e) => String(e.satisfiesPredicate ?? '-')],
]

const diffsOf = <A,>(a: A, b: A, fields: [string, (value: A) => string][]): Diff[] =>
  fields.flatMap(([what, show]) => {
    const [va, vb] = [show(a), show(b)]
    return va === vb ? [] : [{ what, a: va, b: vb, json: what === 'context' }]
  })

const absent = (step: GenerationStep | undefined) => (step ? 'evaluated' : 'not evaluated (sequence ended)')

// The first point where two traces diverge: the earliest step, and within it the earliest rule evaluation, that differs.
const firstMismatch = (a: Entry[], b: Entry[]): Mismatch | undefined => {
  const location = firstTraceMismatch(a, b)
  return location && { ...location, resultPosition: firstResultMismatch(a, b) }
}

const ruleSetsTried = (step: GenerationStep) => step.evaluations.map((e) => ruleSetLabels[e.kind]).join(', ')

const firstTraceMismatch = (a: Entry[], b: Entry[]): Omit<Mismatch, 'resultPosition'> | undefined => {
  const unruled = { kind: undefined, ruleIndex: undefined, ruleA: undefined, ruleB: undefined }
  for (let k = 0; k < Math.max(a.length, b.length); k++) {
    const [sa, sb] = [a[k]?.step, b[k]?.step]
    if (!sa || !sb) {
      const position = (sa ?? sb)!.position
      return { position, ...unruled, diffs: [{ what: 'step', a: absent(sa), b: absent(sb), json: false }] }
    }
    const [va, vb] = [sa.evaluations, sb.evaluations]
    for (let j = 0; j < Math.max(va.length, vb.length); j++) {
      const [ea, eb] = [va[j], vb[j]]
      if (!ea || !eb || ea.kind !== eb.kind)
        return { position: sa.position, ...unruled, diffs: [{ what: 'rule sets tried', a: ruleSetsTried(sa), b: ruleSetsTried(sb), json: false }] }
      for (let i = 0; i < Math.max(ea.rules.length, eb.rules.length); i++) {
        const [ra, rb] = [ea.rules[i], eb.rules[i]]
        const location = { position: sa.position, kind: ea.kind, ruleIndex: i, ruleA: ra?.rule, ruleB: rb?.rule }
        if (!ra || !rb) return { ...location, diffs: [{ what: 'rule', a: ra ? 'evaluated' : 'no rule', b: rb ? 'evaluated' : 'no rule', json: false }] }
        // Rules of different types (e.g. after reordering) have nothing meaningful to diff field by field.
        if (ruleKind(ra.rule) !== ruleKind(rb.rule)) return { ...location, diffs: [] }
        const diffs = diffsOf(ra, rb, evaluationFields)
        if (diffs.length > 0) return { ...location, diffs }
      }
      const diffs = diffsOf(ea, eb, [['final candidates', (e) => titles(e.matching)]])
      if (diffs.length > 0) return { position: sa.position, ...unruled, kind: ea.kind, diffs }
    }
    const diffs = diffsOf(sa, sb, [['picked item', (s) => (s.item ? itemTitle(s.item) : 'none')]])
    if (diffs.length > 0) return { position: sa.position, ...unruled, diffs }
  }
  return undefined
}

type FocusRequest = { position: number }

// A single line in both states, so editing rules never shifts the layout. Details only open on request.
const MismatchView = ({
  mismatch,
  pending,
  labels,
  open,
  onToggle,
  onFocus,
}: {
  mismatch: Mismatch | undefined
  // A config is still loading, so its results may not match its inputs yet: nothing to compare.
  pending: boolean
  labels: [string, string]
  open: boolean
  onToggle: (open: boolean) => void
  onFocus: (position: number) => void
}) => {
  if (pending)
    return (
      <div className="mismatch-summary same">
        <div className="row">Comparing...</div>
      </div>
    )
  if (!mismatch)
    return (
      <div className="mismatch-summary same">
        <div className="row">No differences in the trace.</div>
      </div>
    )
  const { position, kind, ruleIndex, ruleA, ruleB, diffs, resultPosition } = mismatch
  const where = kind && ruleSetLabels[kind].toLowerCase()
  const sameRule = ruleA && ruleB && canonical(ruleA) === canonical(ruleB)
  return (
    <details className="mismatch-summary" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary className="row">
        <strong>
          {resultPosition === undefined ? 'Same results' : `Results differ from position ${resultPosition}`} · first
          trace mismatch: position {position}
          {ruleIndex !== undefined ? `, ${where} ${ruleIndex + 1}` : where ? `, after all ${where}` : ''}
        </strong>
        <button
          className="secondary"
          onClick={(e) => {
            e.preventDefault()
            onFocus(position)
          }}
        >
          Focus
        </button>
        <span className="hint">{diffs.length === 0 ? 'different rule types' : diffs.map((diff) => diff.what).join(', ')}</span>
      </summary>
      {ruleIndex !== undefined &&
        (sameRule ? (
          <p className="hint">{describeRule(ruleA)}</p>
        ) : (
          <p className="hint">
            {labels[0]}: {ruleA ? describeRule(ruleA) : 'none'} · {labels[1]}: {ruleB ? describeRule(ruleB) : 'none'}
          </p>
        ))}
      {diffs.length > 0 && (
        <table>
          <thead>
            <tr>
              <th />
              <th>{labels[0]}</th>
              <th>{labels[1]}</th>
            </tr>
          </thead>
          <tbody>
            {diffs.map((diff) => (
              <tr key={diff.what}>
                <th>{diff.what}</th>
                <DiffCells a={diff.a} b={diff.b} json={diff.json} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  )
}

// The earlier position a rule evaluation points back to (spacing's last match), if any.
const lastMatchLabel = 'last match of hovered rule'

const referencedPosition = (evaluation: RuleEvaluation): number | undefined => {
  const position = evaluation.context.lastMatchPosition
  return typeof position === 'number' ? position : undefined
}

const StepView = ({
  entry: { step, seed },
  hoveredRule,
  onHover,
  onSeed,
  mismatch,
  resultMismatch,
  focusRequest,
  referenced,
}: {
  entry: Entry
  hoveredRule: Hovered | undefined
  // The position, if any, the hovered rule evaluation refers to.
  onHover: (hovered: Hovered | undefined, referencedPosition?: number) => void
  onSeed: (seed: Seed) => void
  // Whether a hovered rule evaluation refers to this step's position.
  referenced: boolean
  // Set when this step holds the first trace mismatch between compared panes.
  mismatch: MismatchLocation | undefined
  // Whether this step is the first one whose picked item differs between compared panes.
  resultMismatch: boolean
  focusRequest: FocusRequest | undefined
}) => {
  const highlight = highlightFor(step, hoveredRule)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLLIElement>(null)
  // Only react to focus requests made while this step is mounted, never to one that predates it.
  const handledFocus = useRef(focusRequest)

  useEffect(() => {
    if (focusRequest === handledFocus.current) return
    handledFocus.current = focusRequest
    if (focusRequest?.position !== step.position) return
    setOpen(true)
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }, [focusRequest, step.position])

  const onCardClick = (e: React.MouseEvent) => {
    if (e.target instanceof Element && e.target.closest('a')) return
    setOpen(!open)
  }

  return (
    <li
      ref={ref}
      className={`step ${highlight.className} ${mismatch ? 'trace-mismatch' : ''} ${resultMismatch ? 'result-mismatch' : ''}`}
    >
      <div className="card" onClick={onCardClick}>
        {step.item ? (
          <ItemRow
            item={step.item}
            position={step.position}
            highlight={highlight.predicate}
            reference={referenced ? lastMatchLabel : undefined}
          />
        ) : (
          <div className="item none">
            <span className="index">{step.position}</span>
            <span>Nothing matched the rules.</span>
          </div>
        )}
      </div>
      <details className="trace" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          {formatNanos(step.durationNanos)} · seed{' '}
          <button
            className="link"
            title="Use this seed"
            onClick={(e) => {
              e.preventDefault()
              onSeed(seed)
            }}
          >
            {seed}
          </button>{' '}
          · <span title="How many items the randomizer picked from">{step.pickedFrom} {step.pickedFrom === 1 ? 'match' : 'matches'}</span>
        </summary>
        {/* Only built while open: a closed trace has nothing to show, and rebuilding it on every hover is the churn. */}
        {open &&
          step.evaluations.map((evaluation) => (
            <table key={evaluation.kind}>
              <caption>
                {evaluation.matching.length === 0 ? (
                  `${ruleSetLabels[evaluation.kind]} · 0 matching`
                ) : (
                  <details>
                    <summary>
                      {ruleSetLabels[evaluation.kind]} · {evaluation.matching.length} matching
                    </summary>
                    <ul>
                      {evaluation.matching.map((item) => (
                        <li key={item.id}>
                          <PreviewedItem item={item} />
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </caption>
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Outcome</th>
                  <th className="number">Matched</th>
                  <th className="number">Rejected</th>
                  <th className="number">Time</th>
                </tr>
              </thead>
              <tbody>
                {evaluation.rules.map((ruleEvaluation, i) => (
                  <EvaluationRow
                    key={i}
                    evaluation={ruleEvaluation}
                    onHover={(rule) =>
                      rule ? onHover({ kind: evaluation.kind, rule }, referencedPosition(ruleEvaluation)) : onHover(undefined)
                    }
                    hovered={isHovered(evaluation.kind, ruleEvaluation.rule, hoveredRule)}
                    mismatch={mismatch?.kind === evaluation.kind && mismatch.ruleIndex === i}
                  />
                ))}
              </tbody>
            </table>
          ))}
      </details>
    </li>
  )
}

const randomSeed = (): Seed => String(crypto.getRandomValues(new BigInt64Array(1))[0])

const isSeed = (text: string) => /^-?\d+$/.test(text) && BigInt.asIntN(64, BigInt(text)) === BigInt(text)

const parseSeeds = (text: string): Seed[] | undefined => {
  const parts = text.split(/[\s,]+/).filter((part) => part !== '')
  return parts.every(isSeed) ? parts.map((part) => String(BigInt(part))) : undefined
}

type Call = { rules: RuleSet; experiments: Experiment[]; seed: Seed; count: number }

// The calls made so far are fully described by their seeds: the first one is a Generate (of `length` items), the rest are One more.
const callsFor = (seeds: Seed[], pane: Pane, length: number): Call[] =>
  seeds.map((seed, i) => ({
    rules: pane.rules ? enabledRuleSet(pane.rules) : { talks: [], ads: [] },
    experiments: pane.experiments,
    seed,
    count: i === 0 ? length : 1,
  }))

const parseParam = <A,>(params: URLSearchParams, name: string, schema: z.ZodType<A>): A | undefined => {
  const value = params.get(name)
  if (value === null) return undefined
  try {
    const result = schema.safeParse(JSON.parse(value))
    return result.success ? result.data : undefined
  } catch {
    return undefined
  }
}

type RuleEntry = { rule: Rule; enabled: boolean }

const toEntries = (rules: Rule[], disabled: number[] = []): RuleEntry[] =>
  rules.map((rule, i) => ({ rule, enabled: !disabled.includes(i) }))

const enabledRules = (entries: RuleEntry[]) => entries.filter((entry) => entry.enabled).map((entry) => entry.rule)

type Rules = Record<ItemKind, RuleEntry[]>

type Disabled = Partial<Record<keyof RuleSet, number[]>>

const toRules = (set: RuleSet, disabled: Disabled = {}): Rules => ({
  talk: toEntries(set.talks, disabled.talks),
  ad: toEntries(set.ads, disabled.ads),
})

const ruleSetOf = (rules: Rules, pick: (entries: RuleEntry[]) => Rule[]): RuleSet => ({
  talks: pick(rules.talk),
  ads: pick(rules.ad),
})

const enabledRuleSet = (rules: Rules) => ruleSetOf(rules, enabledRules)

// Disabled rules included: the URL keeps them, with their indices listed separately.
const fullRuleSet = (rules: Rules) => ruleSetOf(rules, (entries) => entries.map((entry) => entry.rule))

type Pane = {
  rules: Rules | undefined
  experiments: Experiment[]
  entries: Entry[]
}

const emptyPane = (rules: Rules | undefined, experiments: Experiment[]): Pane => ({ rules, experiments, entries: [] })

const allExperiments = ExperimentSchema.options

const experimentDescriptions: Record<Experiment, string> = {
  'never-skippable': 'Rules ignore their skippable flag',
}

const maxPanes = 2

// What Save as JSON writes, and dropping a file onto the page loads: every call behind each compared playlist.
export const SavedFileSchema = z.object({
  playlists: z
    .array(
      z.object({
        config: z.string().optional(),
        calls: z.array(z.object({ request: PreviewInputSchema, response: PreviewOutputSchema })).min(1),
      }),
    )
    .min(1)
    .max(maxPanes),
})

export type SavedFile = z.infer<typeof SavedFileSchema>

// A saved file restores the playlists as they were, without calling the backend. Its seeds come back frozen, so
// the URL still regenerates the same calls.
const fromSaved = (saved: SavedFile) => {
  const panes: Pane[] = saved.playlists.map(({ calls }) => ({
    rules: toRules(calls[0].request.rules),
    experiments: calls[0].request.experiments ?? [],
    entries: calls.flatMap((exchange) => exchange.response.trace.map((step) => ({ step, seed: String(exchange.request.seed), exchange }))),
  }))
  // Seeds are shared by the panes; one that ran out of items earlier made fewer calls.
  const longest = saved.playlists.map(({ calls }) => calls).reduce((a, b) => (b.length > a.length ? b : a))
  const callSeeds = longest.map(({ request }) => String(request.seed))
  const first = saved.playlists[0].calls[0].request
  return { inspected: undefined, seeds: callSeeds.join(', '), history: first.history, length: first.count, panes, callSeeds }
}

const fromUrl = () => {
  const url = readUrl()
  return {
    ...url,
    panes: url.panes.map(({ rules, experiments }) => emptyPane(rules, experiments)),
    callSeeds: [] as Seed[],
  }
}

const paramPrefix = (index: number) => (index === 0 ? '' : 'compare-')

const paneLabel = (index: number) => String.fromCharCode('A'.charCodeAt(0) + index)

type UrlPane = { rules: Rules | undefined; experiments: Experiment[] }

const readUrl = () => {
  const params = new URLSearchParams(window.location.search)
  const readPane = (index: number): UrlPane => {
    const prefix = paramPrefix(index)
    const rules = parseParam(params, `${prefix}rules`, RuleSetSchema)
    const indices = z.array(z.number().int()).optional()
    const disabled = parseParam(params, `${prefix}disabled`, z.object({ talks: indices, ads: indices })) ?? {}
    return {
      rules: rules && toRules(rules, disabled),
      experiments: parseParam(params, `${prefix}experiments`, z.array(ExperimentSchema)) ?? [],
    }
  }
  const panes = [readPane(0)]
  if (params.has(`${paramPrefix(1)}rules`)) panes.push(readPane(1))
  return {
    inspected: readInspected(params),
    seeds: params.get('seeds') ?? '',
    history: parseParam(params, 'history', z.array(ItemIdSchema)) ?? [],
    length: parseParam(params, 'length', z.number().int().min(1)) ?? defaultLength,
    panes,
  }
}

// A preview of a production playlist's first items, up to a position. Its seeds are looked up when it opens, and
// from then on the URL holds them instead. Without rules, it uses the current ones.
export const inspectSearch = (playlistId: PlaylistId, position: number) =>
  `?${new URLSearchParams({ playlist: playlistId, position: String(position) })}`

type Inspected = { playlistId: PlaylistId; position: number }

const readInspected = (params: URLSearchParams): Inspected | undefined => {
  const playlistId = PlaylistIdSchema.safeParse(params.get('playlist'))
  const position = parseParam(params, 'position', z.number().int().min(1))
  return playlistId.success && position !== undefined ? { playlistId: playlistId.data, position } : undefined
}

// The calls that made the inspected items: creating the playlist made the first `length`, each later seed one more.
const seedsToCalls = (perItem: Seed[]) => {
  const created = perItem.filter((seed) => seed === perItem[0]).length
  return { seeds: [...perItem.slice(0, 1), ...perItem.slice(created)], length: created }
}

// The URL holds the user-supplied inputs only. Results are reproduced from them: with seeds filled in, a link
// regenerates the same items on load.
const writeUrl = (panes: Pane[], seeds: string, history: ItemId[], length: number) => {
  const params = new URLSearchParams()
  panes.forEach((pane, i) => {
    const prefix = paramPrefix(i)
    const rules = pane.rules ?? { talk: [], ad: [] }
    params.set(`${prefix}rules`, JSON.stringify(fullRuleSet(rules)))
    const disabled: Disabled = {}
    for (const kind of itemKinds) {
      const indices = rules[kind].flatMap((entry, j) => (entry.enabled ? [] : [j]))
      if (indices.length > 0) disabled[ruleSetKeys[kind]] = indices
    }
    if (Object.keys(disabled).length > 0) params.set(`${prefix}disabled`, JSON.stringify(disabled))
    if (pane.experiments.length > 0) params.set(`${prefix}experiments`, JSON.stringify(pane.experiments))
  })
  if (seeds.trim() !== '') params.set('seeds', seeds.trim())
  if (history.length > 0) params.set('history', JSON.stringify(history))
  if (length !== defaultLength) params.set('length', String(length))
  const url = `${window.location.pathname}?${params}`
  if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', url)
}

const historyOf = (entries: Entry[]) => entries.flatMap(({ step }) => (step.item ? [step.item.id] : []))

const execute = async (call: Call, base: ItemId[], entries: Entry[]): Promise<Entry[]> => {
  const request: PreviewInput = {
    rules: call.rules,
    seed: call.seed,
    count: call.count,
    history: [...base, ...historyOf(entries)],
    experiments: call.experiments.length > 0 ? call.experiments : undefined,
  }
  const response = await previewApi.preview(request)
  const exchange = { request, response }
  return [...entries, ...response.trace.map((step) => ({ step, seed: call.seed, exchange }))]
}

// Make the calls in order. Once a call ends the sequence (nothing matched), later ones are skipped, as One more is.
const replay = (calls: Call[], history: ItemId[]) =>
  calls.reduce<Promise<Entry[]>>(
    (entries, call) =>
      entries.then((previous) =>
        previous.length > 0 && !previous[previous.length - 1].step.item ? previous : execute(call, history, previous),
      ),
    Promise.resolve([]),
  )

const describeError = (error: unknown) =>
  error instanceof UnexpectedResponseError
    ? `${error.status}: ${JSON.stringify(error.body)}`
    : error instanceof Error
      ? error.message
      : String(error)

const isExhausted = (pane: Pane) => pane.entries.length > 0 && !pane.entries[pane.entries.length - 1].step.item

const RuleList = ({
  kind,
  rules,
  defaults,
  diffs,
  stats,
  hoveredRule,
  onHover,
  onChange,
}: {
  kind: ItemKind
  rules: RuleEntry[]
  stats: Map<string, RuleStats>
  defaults: Rule[] | undefined
  diffs: RuleDiff[] | undefined
  hoveredRule: Hovered | undefined
  onHover: (hovered: Hovered | undefined) => void
  onChange: (rules: RuleEntry[]) => void
}) => {
  const updateRule = (index: number, entry: RuleEntry) => onChange(rules.map((r, i) => (i === index ? entry : r)))

  const moveRule = (from: number, to: number) => {
    const next = [...rules]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onChange(next)
  }

  return (
    <details className="rule-group" open>
      <summary>
        <h2>
          {ruleSetLabels[kind]} <span className="header-count">{rules.length}</span>
        </h2>
      </summary>
      <ol className="rules">
        {rules.map(({ rule, enabled }, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <li className="separator" aria-hidden="true">
                ·
              </li>
            )}
            <RuleEditor
              rule={rule}
              enabled={enabled}
              diff={diffs?.[i]}
              stats={enabled ? stats.get(canonical(rule)) : undefined}
              onToggle={(next) => updateRule(i, { rule, enabled: next })}
              onChange={(next) => updateRule(i, { rule: next, enabled })}
              onRemove={() => onChange(rules.filter((_, j) => j !== i))}
              onMoveUp={i > 0 ? () => moveRule(i, i - 1) : undefined}
              onMoveDown={i < rules.length - 1 ? () => moveRule(i, i + 1) : undefined}
              onHover={(hovered) => onHover(hovered && { kind, rule: hovered })}
              hovered={isHovered(kind, rule, hoveredRule)}
            />
          </Fragment>
        ))}
      </ol>
      <div className="actions">
        <button className="secondary" onClick={() => onChange([...rules, { rule: newRule('require', false), enabled: true }])}>
          Add rule
        </button>
        <button className="secondary" onClick={() => defaults && onChange(toEntries(defaults))} disabled={!defaults}>
          Reset to defaults
        </button>
      </div>
    </details>
  )
}

const PaneView = ({
  pane,
  label,
  defaultRules,
  byId,
  hoveredRule,
  onHover,
  onChange,
  onRemove,
  onSeed,
  base,
  onRemoveFromHistory,
  mismatch,
  focusRequest,
  ruleDiffs,
  otherExperiments,
}: {
  ruleDiffs: Record<ItemKind, RuleDiff[]> | undefined
  // The other compared config's experiments, to highlight differences.
  otherExperiments: Experiment[] | undefined
  base: ItemId[]
  // History is shared, so this removes the item from every compared config.
  onRemoveFromHistory: (index: number) => void
  mismatch: Mismatch | undefined
  focusRequest: FocusRequest | undefined
  pane: Pane
  label: string | undefined
  defaultRules: RuleSet | undefined
  byId: Map<ItemId, PlaylistItem>
  hoveredRule: Hovered | undefined
  onHover: (hovered: Hovered | undefined) => void
  onChange: (pane: Pane) => void
  onRemove: (() => void) | undefined
  onSeed: (seed: Seed) => void
}) => {
  const { entries } = pane
  // Local to the pane: a position in one compared config says nothing about the other's.
  const [referenced, setReferenced] = useHover(samePosition)
  const rules = pane.rules ?? { talk: [], ad: [] }
  const stats = useMemo(() => ruleStatsOf(entries), [entries])

  return (
    <div className="preview">
      <aside className="panel">
        {label && (
          <div className="pane-header">
            <h2>Config {label}</h2>
            {onRemove && (
              <button className="icon" onClick={onRemove} aria-label={`Remove config ${label}`}>
                ✕
              </button>
            )}
          </div>
        )}
        {itemKinds.map((kind) => (
          <RuleList
            key={kind}
            kind={kind}
            rules={rules[kind]}
            defaults={defaultRules?.[ruleSetKeys[kind]]}
            diffs={ruleDiffs?.[kind]}
            stats={stats[kind]}
            hoveredRule={hoveredRule}
            onHover={onHover}
            onChange={(next) => onChange({ ...pane, rules: { ...rules, [kind]: next } })}
          />
        ))}
        <h2>Experiments</h2>
        <ul className="experiments">
          {allExperiments.map((experiment) => {
            const on = pane.experiments.includes(experiment)
            const differs = otherExperiments !== undefined && otherExperiments.includes(experiment) !== on
            return (
              <li key={experiment}>
                <label className={`check ${differs ? 'differs' : ''}`} title={experimentDescriptions[experiment]}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      onChange({
                        ...pane,
                        experiments: e.target.checked
                          ? allExperiments.filter((x) => x === experiment || pane.experiments.includes(x))
                          : pane.experiments.filter((x) => x !== experiment),
                      })
                    }
                  />
                  <code>{experiment}</code>
                  <span className="hint">{experimentDescriptions[experiment]}</span>
                </label>
              </li>
            )
          })}
        </ul>
      </aside>
      <div className="results">
        <h2>
          Playlist <span className="header-count">{entries.filter(({ step }) => step.item).length}</span>
          {base.length > 0 && entries.length > 0 && <span className="hint"> + {base.length} from history</span>}
        </h2>
        {base.length > 0 && entries.length > 0 && (
          <ol className="items injected">
            {base.map((id, i) => {
              const item = byId.get(id)
              return item ? <ItemRow
                  key={i}
                  item={item}
                  position={i + 1}
                  reference={referenced === i + 1 ? lastMatchLabel : undefined}
                  onRemove={() => onRemoveFromHistory(i)}
                /> : null
            })}
          </ol>
        )}
        <ol className="items">
          {entries.map((entry, i) => (
            <StepView
              key={i}
              entry={entry}
              hoveredRule={hoveredRule}
              onHover={(hovered, position) => {
                onHover(hovered)
                setReferenced(position)
              }}
              referenced={referenced === entry.step.position}
              onSeed={onSeed}
              mismatch={mismatch && mismatch.position === entry.step.position ? mismatch : undefined}
              resultMismatch={mismatch?.resultPosition === entry.step.position}
              focusRequest={focusRequest}
            />
          ))}
        </ol>
        {isExhausted(pane) && <p className="meta">Nothing matched, so the sequence ends here.</p>}
      </div>
    </div>
  )
}

export const Preview = ({ active, loaded }: { active: boolean; loaded?: SavedFile }) => {
  const [initial] = useState(() => (loaded ? fromSaved(loaded) : fromUrl()))
  const [defaultRules, setDefaultRules] = useState<RuleSet>()
  const [items, setItems] = useState<PlaylistItem[]>()
  const [panes, setPanes] = useState<Pane[]>(initial.panes)
  const [history, setHistory] = useState<ItemId[]>(initial.history)
  const [seedText, setSeedText] = useState(initial.seeds)
  const [length, setLength] = useState(initial.length)
  // The seed used by each call so far. Shared by all panes, so identical configs give identical results.
  const [callSeeds, setCallSeeds] = useState<Seed[]>(initial.callSeeds)
  // Until an inspected playlist's seeds are known, the URL keeps naming the playlist.
  const [lookingUp, setLookingUp] = useState(initial.inspected !== undefined)
  const [crafting, setCrafting] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [hoveredRule, setHoveredRule] = useHover(sameHovered)
  const [mismatchOpen, setMismatchOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState<FocusRequest>()

  useEffect(() => {
    let active = true
    Promise.all([previewApi.getDefaultRules({}), bffGet('/bff/items', {})])
      .then(([{ rules }, items]) => {
        if (active) {
          setDefaultRules(rules)
          setPanes((current) => current.map((pane) => ({ ...pane, rules: pane.rules ?? toRules(rules) })))
          setItems(items)
        }
      })
      .catch((e) => active && setError(describeError(e)))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!initial.inspected) return
    const { playlistId, position } = initial.inspected
    let active = true
    previewApi
      .findAllSeeds({ playlistId })
      .then(({ seeds }) => {
        if (!active) return
        const calls = seedsToCalls(seeds.slice(0, position).map(String))
        setSeedText(calls.seeds.join(', '))
        setLength(Math.max(1, calls.length))
      })
      .catch((e) => active && setError(describeError(e)))
      .finally(() => active && setLookingUp(false))
    return () => {
      active = false
    }
  }, [initial])

  const allRulesLoaded = panes.every((pane) => pane.rules)

  useEffect(() => {
    if (active && allRulesLoaded && !lookingUp) writeUrl(panes, seedText, history, length)
  }, [active, allRulesLoaded, lookingUp, panes, seedText, history, length])

  const seeds = parseSeeds(seedText)
  const byId = useMemo(() => new Map((items ?? []).map((item) => [item.id, item])), [items])
  const generated = panes.some((pane) => pane.entries.length > 0)
  const canContinue = panes.some((pane) => pane.entries.length > 0 && !isExhausted(pane))
  const comparing = panes.length > 1
  const comparable = comparing && panes.every((pane) => pane.entries.length > 0)
  // Panes with a request in flight, by its token. Results arrive per pane, so until all have landed the panes may
  // show results of different inputs (one new, one old), and comparing them would flash bogus mismatches.
  const [inFlight, setInFlight] = useState<Partial<Record<number, number>>>({})
  const settled = Object.keys(inFlight).length === 0
  // Derived from the panes only, so hovering (which re-renders the page) doesn't redo them.
  const mismatch = useMemo(
    () => (comparable && settled ? firstMismatch(panes[0].entries, panes[1].entries) : undefined),
    [comparable, settled, panes],
  )
  const [rulesA, rulesB] = [panes[0]?.rules, panes[1]?.rules]
  const ruleDiffPairs = useMemo(
    () =>
      comparing && rulesA && rulesB ? { talk: diffRules(rulesA.talk, rulesB.talk), ad: diffRules(rulesA.ad, rulesB.ad) } : undefined,
    [comparing, rulesA, rulesB],
  )
  const ruleDiffs = (index: number) => ruleDiffPairs && { talk: ruleDiffPairs.talk[index], ad: ruleDiffPairs.ad[index] }

  // Latest request per pane, so results of stale requests (e.g. while typing) are dropped.
  const requests = useRef<number[]>([])
  const requestCounter = useRef(0)
  const cancelRequests = () => {
    requests.current = []
    setInFlight({})
  }

  // Starts a request for a pane, superseding any earlier one for it.
  const beginRequest = (index: number) => {
    const token = ++requestCounter.current
    requests.current[index] = token
    setInFlight((current) => ({ ...current, [index]: token }))
    return token
  }

  // Only the pane's latest request clears its in-flight mark.
  const endRequest = (index: number, token: number) =>
    setInFlight((current) => {
      if (current[index] !== token) return current
      const rest = { ...current }
      delete rest[index]
      return rest
    })

  // (Re)generate a pane's results from scratch: the given seeds' calls, made with the pane's own config.
  // Every input change goes through here, so results always reflect the inputs shown next to them.
  const regenerate = (
    index: number,
    pane: Pane,
    seedsUsed: Seed[],
    fromHistory: ItemId[],
    count: number = length,
  ): Promise<void> => {
    if (seedsUsed.length === 0) return Promise.resolve()
    const token = beginRequest(index)
    return replay(callsFor(seedsUsed, pane, count), fromHistory)
      .then((entries) => {
        if (requests.current[index] === token) setPanes((current) => current.map((p, i) => (i === index ? { ...p, entries } : p)))
      })
      .finally(() => endRequest(index, token))
  }

  const regenerateAll = async (seedsUsed: Seed[], fromHistory: ItemId[], current: Pane[] = panes, count: number = length) => {
    setLoading(true)
    setError(undefined)
    try {
      await Promise.all(current.map((pane, i) => regenerate(i, pane, seedsUsed, fromHistory, count)))
    } catch (e) {
      setError(describeError(e))
    } finally {
      setLoading(false)
    }
  }

  // Seeds from the URL (or of the inspected playlist) reproduce the results they were frozen with, once the rules are known. A loaded file already
  // has its results.
  const autoGenerated = useRef(loaded !== undefined)
  useEffect(() => {
    if (autoGenerated.current || !allRulesLoaded || lookingUp) return
    autoGenerated.current = true
    const urlSeeds = parseSeeds(seedText)
    if (!urlSeeds || urlSeeds.length === 0) return
    setCallSeeds(urlSeeds)
    regenerateAll(urlSeeds, history)
  })

  // Once the inspected item's step is there, scroll to it. Its request has to come after the step is mounted.
  const focusedInspected = useRef(false)
  useEffect(() => {
    if (!initial.inspected || focusedInspected.current || panes[0].entries.length === 0) return
    focusedInspected.current = true
    setFocusRequest({ position: initial.inspected.position })
  }, [initial, panes])

  const nextSeed = (index: number) => (!seeds || seeds.length === 0 ? randomSeed() : seeds[Math.min(index, seeds.length - 1)])

  const generate = () => {
    const next = [nextSeed(0)]
    setCallSeeds(next)
    regenerateAll(next, history)
  }

  // One more call on every pane that hasn't run out of items.
  const oneMore = async () => {
    const seed = nextSeed(callSeeds.length)
    const next = [...callSeeds, seed]
    setCallSeeds(next)
    setLoading(true)
    setError(undefined)
    try {
      await Promise.all(
        panes.map(async (pane, index) => {
          if (pane.entries.length === 0 || isExhausted(pane)) return
          const token = beginRequest(index)
          try {
            const [call] = callsFor([seed], pane, length)
            const entries = await execute({ ...call, count: 1 }, history, pane.entries)
            if (requests.current[index] === token) setPanes((current) => current.map((p, i) => (i === index ? { ...p, entries } : p)))
          } finally {
            endRequest(index, token)
          }
        }),
      )
    } catch (e) {
      setError(describeError(e))
    } finally {
      setLoading(false)
    }
  }

  // Freezing only pins the seeds used so far into the seeds input (and so the URL).
  const frozenSeedText = callSeeds.join(', ')
  const frozen = callSeeds.length > 0 && seedText.trim() === frozenSeedText
  const freeze = () => setSeedText(frozenSeedText)

  const updatePane = (index: number, pane: Pane) => {
    setPanes((current) => current.map((p, i) => (i === index ? pane : p)))
    const current = panes[index]
    if (pane.rules !== current?.rules || pane.experiments !== current?.experiments)
      regenerate(index, pane, callSeeds, history).catch((e) => setError(describeError(e)))
  }

  const updateHistory = (next: ItemId[]) => {
    setHistory(next)
    regenerateAll(callSeeds, next)
  }

  const updateLength = (next: number) => {
    setLength(next)
    regenerateAll(callSeeds, history, panes, next)
  }

  const compare = () => {
    cancelRequests()
    setPanes([...panes, { ...panes[panes.length - 1] }])
  }

  const removePane = (index: number) => {
    cancelRequests()
    setPanes(panes.filter((_, i) => i !== index))
  }

  return (
    <div
      className={`compare ${comparing ? 'comparing' : ''} ${mismatch ? (mismatch.resultPosition !== undefined ? 'results-differ' : 'trace-differs') : ''}`}
    >
      <KnownGenders />
      <div className="shared">
        <section>
          <h2>Seeds</h2>
          <div className="seeds">
            <input
              className={seeds ? '' : 'invalid'}
              placeholder="Random for each call"
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
            />
            <button className="secondary" onClick={() => setSeedText('')} disabled={seedText === ''}>
              Clear
            </button>
          </div>
          <p className="hint">One per call, comma-separated; the last one repeats. Empty means random. Links with seeds regenerate on load.</p>
        </section>
        <section>
          <h2>History</h2>
          {history.length === 0 ? (
            <p className="hint">Empty. Generated items start at position 1.</p>
          ) : (
            <ol className="history-list">
              {history.map((id, i) => (
                <li key={i}>{byId.has(id) ? itemTitle(byId.get(id)!) : id}</li>
              ))}
            </ol>
          )}
          <div className="actions">
            <button className="secondary" onClick={() => setCrafting(true)} disabled={!items}>
              Craft history
            </button>
            <button className="secondary" onClick={() => updateHistory([])} disabled={history.length === 0}>
              Clear
            </button>
          </div>
        </section>
      </div>
      <div className="toolbar">
        <label className="length" title="How many items Generate produces">
          Length
          <input type="number" min={1} value={length} onChange={(e) => updateLength(positiveInt(e.target.value))} />
        </label>
        <button onClick={generate} disabled={loading || !seeds || !allRulesLoaded}>
          Generate
        </button>
        <button onClick={oneMore} disabled={loading || !seeds || !canContinue}>
          {loading ? 'Loading...' : 'One more'}
        </button>
        <button
          className="secondary"
          onClick={freeze}
          disabled={loading || !generated || frozen}
          title="Pin the seeds used so far into the seeds input, so the link reproduces these results"
        >
          {frozen ? 'Seeds frozen' : 'Freeze seeds'}
        </button>
        <SaveButton panes={panes} seeds={callSeeds} disabled={loading || !generated} />
        <span className="spacer" />
        {panes.length < maxPanes && (
          <button className="secondary" onClick={compare} disabled={loading}>
            Compare
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {comparable && (
        <MismatchView
          mismatch={mismatch}
          pending={!settled}
          labels={[paneLabel(0), paneLabel(1)]}
          open={mismatchOpen}
          onToggle={setMismatchOpen}
          onFocus={(position) => setFocusRequest({ position })}
        />
      )}
      <div className="panes">
        {panes.map((pane, i) => (
          <PaneView
            key={i}
            pane={pane}
            base={history}
            onRemoveFromHistory={(index) => updateHistory(history.filter((_, j) => j !== index))}
            mismatch={mismatch}
            focusRequest={focusRequest}
            ruleDiffs={ruleDiffs(i)}
            otherExperiments={comparing ? panes[1 - i]?.experiments : undefined}
            label={comparing ? paneLabel(i) : undefined}
            defaultRules={defaultRules}
            byId={byId}
            hoveredRule={hoveredRule}
            onHover={setHoveredRule}
            onChange={(next) => updatePane(i, next)}
            onRemove={comparing && !loading ? () => removePane(i) : undefined}
            onSeed={setSeedText}
          />
        ))}
      </div>
      {crafting && items && (
        <CraftHistory items={items} history={history} onSave={updateHistory} onClose={() => setCrafting(false)} />
      )}
    </div>
  )
}
