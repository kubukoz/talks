import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { previewApi } from './api'
import { CraftHistory } from './CraftHistory'
import { DiffCells } from './Diff'
import {
  ExperimentSchema,
  RuleSchema,
  UnexpectedResponseError,
  type CountryCode,
  type Experiment,
  type GenerationStep,
  type Rule,
  type RuleEvaluation,
  type Talk,
  type TalkId,
  TalkIdSchema,
  type TalkPredicate,
} from './generated'
import { TalkRow } from './TalkRow'

const initialCount = 5

type PredicateKind = 'speakerCountry' | 'hasTag' | 'conference' | 'maxDurationSeconds'

const predicateKinds: Record<PredicateKind, { label: string; defaultValue: string }> = {
  speakerCountry: { label: 'Speaker country', defaultValue: 'PL' },
  hasTag: { label: 'Has tag', defaultValue: 'ai' },
  conference: { label: 'Conference', defaultValue: 'Scalar 2026' },
  maxDurationSeconds: { label: 'Max duration (min)', defaultValue: '30' },
}

const predicateKind = (predicate: TalkPredicate): PredicateKind => Object.keys(predicate)[0] as PredicateKind

const predicateValue = (predicate: TalkPredicate): string =>
  'maxDurationSeconds' in predicate ? String(predicate.maxDurationSeconds / 60) : String(Object.values(predicate)[0])

const makePredicate = (kind: PredicateKind, value: string): TalkPredicate => {
  switch (kind) {
    case 'speakerCountry':
      return { speakerCountry: value.toUpperCase() as CountryCode }
    case 'hasTag':
      return { hasTag: value }
    case 'conference':
      return { conference: value }
    case 'maxDurationSeconds':
      return { maxDurationSeconds: Math.round((Number(value) || 0) * 60) }
  }
}

const describePredicate = (predicate: TalkPredicate) => {
  if ('speakerCountry' in predicate) return `has a speaker from ${predicate.speakerCountry}`
  if ('hasTag' in predicate) return `is tagged "${predicate.hasTag}"`
  if ('conference' in predicate) return `is from ${predicate.conference}`
  return `is at most ${predicate.maxDurationSeconds / 60} min`
}

type RuleKind = 'noRepeats' | 'require' | 'spacing'

const ruleKinds: Record<RuleKind, string> = {
  noRepeats: 'No repeats',
  require: 'Require',
  spacing: 'Spacing',
}

const ruleKind = (rule: Rule): RuleKind => Object.keys(rule)[0] as RuleKind

const describeRule = (rule: Rule) => {
  const description =
    'noRepeats' in rule ? (
      'No repeats'
    ) : 'require' in rule ? (
      <>
        Every talk <span className="predicate">{describePredicate(rule.require.talk)}</span>
      </>
    ) : (
      <>
        Exactly {rule.spacing.n} apart: talk that <span className="predicate">{describePredicate(rule.spacing.talk)}</span>
      </>
    )
  return (
    <>
      {description}
      {isSkippable(rule) && ' (skippable)'}
    </>
  )
}

const isSkippable = (rule: Rule) =>
  'noRepeats' in rule ? rule.noRepeats.skippable : 'require' in rule ? rule.require.skippable : rule.spacing.skippable

const withSkippable = (rule: Rule, skippable: boolean): Rule =>
  'noRepeats' in rule
    ? { noRepeats: { ...rule.noRepeats, skippable } }
    : 'require' in rule
      ? { require: { ...rule.require, skippable } }
      : { spacing: { ...rule.spacing, skippable } }

const newRule = (kind: RuleKind, skippable: boolean): Rule => {
  switch (kind) {
    case 'noRepeats':
      return { noRepeats: { skippable } }
    case 'require':
      return { require: { skippable, talk: { hasTag: 'ai' } } }
    case 'spacing':
      return { spacing: { skippable, n: 3, talk: { speakerCountry: 'PL' as CountryCode } } }
  }
}

const positiveInt = (value: string) => Math.max(1, Number(value) || 1)

type RuleField = 'enabled' | 'skippable' | 'n' | 'predicateKind' | 'predicateValue'

// How a rule in one compared config differs from its counterpart in the other.
type RuleDiff = { unmatched: boolean; fields: RuleField[] }

const ruleFieldDiffs = (a: RuleEntry, b: RuleEntry): RuleField[] => {
  const fields: RuleField[] = []
  if (a.enabled !== b.enabled) fields.push('enabled')
  if (isSkippable(a.rule) !== isSkippable(b.rule)) fields.push('skippable')
  if ('spacing' in a.rule && 'spacing' in b.rule && a.rule.spacing.n !== b.rule.spacing.n) fields.push('n')
  const [pa, pb] = [rulePredicate(a.rule), rulePredicate(b.rule)]
  if (pa && pb) {
    if (predicateKind(pa) !== predicateKind(pb)) fields.push('predicateKind', 'predicateValue')
    else if (predicateValue(pa) !== predicateValue(pb)) fields.push('predicateValue')
  }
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
}: {
  predicate: TalkPredicate
  onChange: (predicate: TalkPredicate) => void
  diff: RuleDiff | undefined
}) => (
  <div className="row predicate">
    <span className="label">Talk</span>
    <select
      className={differs(diff, 'predicateKind')}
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
    <input
      className={differs(diff, 'predicateValue')}
      type={predicateKind(predicate) === 'maxDurationSeconds' ? 'number' : 'text'}
      value={predicateValue(predicate)}
      onChange={(e) => onChange(makePredicate(predicateKind(predicate), e.target.value))}
    />
  </div>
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
}: {
  rule: Rule
  enabled: boolean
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
    <div className="row">
      <input
        type="checkbox"
        className={`toggle ${differs(diff, 'enabled')}`}
        checked={enabled}
        onChange={(e) => onToggle(e.target.checked)}
        title={enabled ? 'Disable rule' : 'Enable rule'}
        aria-label="Enabled"
      />
      <select value={ruleKind(rule)} onChange={(e) => onChange(newRule(e.target.value as RuleKind, isSkippable(rule)))}>
        {(Object.keys(ruleKinds) as RuleKind[]).map((kind) => (
          <option key={kind} value={kind}>
            {ruleKinds[kind]}
          </option>
        ))}
      </select>
      <label className={`check ${differs(diff, 'skippable')}`}>
        <input type="checkbox" checked={isSkippable(rule)} onChange={(e) => onChange(withSkippable(rule, e.target.checked))} />
        skippable
      </label>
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
    {'require' in rule && (
      <>
        <PredicateEditor
          predicate={rule.require.talk}
          onChange={(talk) => onChange({ require: { ...rule.require, talk } })}
          diff={diff}
        />
      </>
    )}
    {'spacing' in rule && (
      <>
        <div className="row">
          <span className="label">Gap</span>
          <input
            className={differs(diff, 'n')}
            type="number"
            min={1}
            value={rule.spacing.n}
            onChange={(e) => onChange({ spacing: { ...rule.spacing, n: positiveInt(e.target.value) } })}
          />
          <span className="hint">matches exactly this far apart</span>
        </div>
        <PredicateEditor
          predicate={rule.spacing.talk}
          onChange={(talk) => onChange({ spacing: { ...rule.spacing, talk } })}
          diff={diff}
        />
      </>
    )}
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
    <td>{describeRule(evaluation.rule)}</td>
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
            {evaluation.rejected.map((talk) => (
              <li key={talk.id}>{talk.title}</li>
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

type Entry = { step: GenerationStep; seed: number }

const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )

const isHovered = (rule: Rule, hoveredRule: Rule | undefined) =>
  hoveredRule !== undefined && canonical(rule) === canonical(hoveredRule)

const rulePredicate = (rule: Rule): TalkPredicate | undefined =>
  'require' in rule ? rule.require.talk : 'spacing' in rule ? rule.spacing.talk : undefined

const highlightFor = (step: GenerationStep, rule: Rule | undefined) => {
  if (!rule || !step.talk) return { className: '' }
  const key = canonical(rule)
  const evaluation = step.evaluation.rules.find((e) => canonical(e.rule) === key)
  if (!evaluation) return { className: '' }
  const talkId = step.talk.id
  return {
    className: evaluation.rejected.some((talk) => talk.id === talkId) ? 'rejected' : 'matched',
    predicate: evaluation.satisfiesPredicate ? rulePredicate(rule) : undefined,
  }
}

type MismatchLocation = { position: number; ruleIndex: number | undefined }

type Diff = { what: string; a: string; b: string; json: boolean }

type Mismatch = MismatchLocation & {
  ruleA: Rule | undefined
  ruleB: Rule | undefined
  diffs: Diff[]
  // The first position where the generated talks differ, if they do at all (otherwise only the trace differs).
  resultPosition: number | undefined
}

const firstResultMismatch = (a: Entry[], b: Entry[]): number | undefined => {
  for (let k = 0; k < Math.max(a.length, b.length); k++) {
    const [sa, sb] = [a[k]?.step, b[k]?.step]
    if (!sa || !sb || (sa.talk?.id ?? null) !== (sb.talk?.id ?? null)) return (sa ?? sb)!.position
  }
  return undefined
}

const titles = (talks: Talk[]) => talks.map((talk) => talk.title).join('\n')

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

const firstTraceMismatch = (a: Entry[], b: Entry[]): Omit<Mismatch, 'resultPosition'> | undefined => {
  for (let k = 0; k < Math.max(a.length, b.length); k++) {
    const [sa, sb] = [a[k]?.step, b[k]?.step]
    if (!sa || !sb) {
      const position = (sa ?? sb)!.position
      return { position, ruleIndex: undefined, ruleA: undefined, ruleB: undefined, diffs: [{ what: 'step', a: absent(sa), b: absent(sb), json: false }] }
    }
    const [ea, eb] = [sa.evaluation.rules, sb.evaluation.rules]
    for (let i = 0; i < Math.max(ea.length, eb.length); i++) {
      const [ra, rb] = [ea[i], eb[i]]
      const location = { position: sa.position, ruleIndex: i, ruleA: ra?.rule, ruleB: rb?.rule }
      if (!ra || !rb) return { ...location, diffs: [{ what: 'rule', a: ra ? 'evaluated' : 'no rule', b: rb ? 'evaluated' : 'no rule', json: false }] }
      // Rules of different types (e.g. after reordering) have nothing meaningful to diff field by field.
      if (ruleKind(ra.rule) !== ruleKind(rb.rule)) return { ...location, diffs: [] }
      const diffs = diffsOf(ra, rb, evaluationFields)
      if (diffs.length > 0) return { ...location, diffs }
    }
    const diffs = diffsOf(sa, sb, [
      ['final candidates', (s) => titles(s.evaluation.matching)],
      ['picked talk', (s) => s.talk?.title ?? 'none'],
    ])
    if (diffs.length > 0) return { position: sa.position, ruleIndex: undefined, ruleA: undefined, ruleB: undefined, diffs }
  }
  return undefined
}

type FocusRequest = { position: number }

// A single line in both states, so editing rules never shifts the layout. Details only open on request.
const MismatchView = ({
  mismatch,
  labels,
  open,
  onToggle,
  onFocus,
}: {
  mismatch: Mismatch | undefined
  labels: [string, string]
  open: boolean
  onToggle: (open: boolean) => void
  onFocus: (position: number) => void
}) => {
  if (!mismatch)
    return (
      <div className="mismatch-summary same">
        <div className="row">No differences in the trace.</div>
      </div>
    )
  const { position, ruleIndex, ruleA, ruleB, diffs, resultPosition } = mismatch
  const sameRule = ruleA && ruleB && canonical(ruleA) === canonical(ruleB)
  return (
    <details className="mismatch-summary" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary className="row">
        <strong>
          {resultPosition === undefined ? 'Same results' : `Results differ from position ${resultPosition}`} · first
          trace mismatch: position {position}
          {ruleIndex !== undefined ? `, rule ${ruleIndex + 1}` : ', after all rules'}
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

const StepView = ({
  entry: { step, seed },
  hoveredRule,
  onHover,
  onSeed,
  mismatch,
  resultMismatch,
  focusRequest,
}: {
  entry: Entry
  hoveredRule: Rule | undefined
  onHover: (rule: Rule | undefined) => void
  onSeed: (seed: number) => void
  // Set when this step holds the first trace mismatch between compared panes.
  mismatch: MismatchLocation | undefined
  // Whether this step is the first one whose picked talk differs between compared panes.
  resultMismatch: boolean
  focusRequest: FocusRequest | undefined
}) => {
  const highlight = highlightFor(step, hoveredRule)
  const [open, setOpen] = useState(false)
  const mismatchRule = mismatch?.ruleIndex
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
        {step.talk ? (
          <TalkRow talk={step.talk} position={step.position} highlight={highlight.predicate} />
        ) : (
          <div className="talk none">
            <span className="index">{step.position}</span>
            <span>No talk matched the rules.</span>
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
          · {step.evaluation.matching.length} matching
        </summary>
        <table>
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
            {step.evaluation.rules.map((evaluation, i) => (
              <EvaluationRow
                key={i}
                evaluation={evaluation}
                onHover={onHover}
                hovered={isHovered(evaluation.rule, hoveredRule)}
                mismatch={mismatchRule === i}
              />
            ))}
          </tbody>
        </table>
      </details>
    </li>
  )
}

const randomSeed = () => Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)

const parseSeeds = (text: string): number[] | undefined => {
  const parts = text.split(/[\s,]+/).filter((part) => part !== '')
  const seeds = parts.map(Number)
  return seeds.every(Number.isSafeInteger) ? seeds : undefined
}

const CallSchema = z.object({
  rules: z.array(RuleSchema),
  // Older frozen links have no experiments.
  experiments: z.array(ExperimentSchema).default([]),
  seed: z.number().int(),
  count: z.number().int(),
})

type Call = z.infer<typeof CallSchema>

const SequenceSchema = z.object({ history: z.array(TalkIdSchema), calls: z.array(CallSchema) })

type Sequence = z.infer<typeof SequenceSchema>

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

type Pane = {
  rules: RuleEntry[] | undefined
  experiments: Experiment[]
  calls: Call[]
  entries: Entry[]
}

const emptyPane = (rules: RuleEntry[] | undefined, experiments: Experiment[]): Pane => ({
  rules,
  experiments,
  calls: [],
  entries: [],
})

const allExperiments = ExperimentSchema.options

const experimentDescriptions: Record<Experiment, string> = {
  'never-skippable': 'Rules ignore their skippable flag',
}

// The same calls (history, seeds, counts), made with the given config. Results always reflect the config
// shown next to them, so every replay goes through this.
const withConfig = (sequence: Sequence, rules: RuleEntry[], experiments: Experiment[]): Sequence => ({
  history: sequence.history,
  calls: sequence.calls.map((call) => ({ ...call, rules: enabledRules(rules), experiments })),
})

const maxPanes = 2

const paramPrefix = (index: number) => (index === 0 ? '' : 'compare-')

const paneLabel = (index: number) => String.fromCharCode('A'.charCodeAt(0) + index)

type UrlPane = { rules: RuleEntry[] | undefined; experiments: Experiment[]; sequence: Sequence | undefined }

const readUrl = () => {
  const params = new URLSearchParams(window.location.search)
  const readPane = (index: number): UrlPane => {
    const prefix = paramPrefix(index)
    const parsedRules = parseParam(params, `${prefix}rules`, z.array(RuleSchema))
    const disabled = parseParam(params, `${prefix}disabled`, z.array(z.number().int())) ?? []
    const rules = parsedRules && toEntries(parsedRules, disabled)
    const experiments = parseParam(params, `${prefix}experiments`, z.array(ExperimentSchema)) ?? []
    const sequence = parseParam(params, `${prefix}sequence`, SequenceSchema)
    return {
      rules,
      experiments,
      // Older links could freeze calls made with a different config than the one shown; replay with the shown one.
      sequence: sequence && rules ? withConfig(sequence, rules, experiments) : sequence,
    }
  }
  const panes = [readPane(0)]
  if (params.has(`${paramPrefix(1)}rules`)) panes.push(readPane(1))
  return {
    seeds: params.get('seeds') ?? '',
    history: parseParam(params, 'history', z.array(TalkIdSchema)) ?? [],
    panes,
  }
}

const writeUrl = (panes: Pane[], seeds: string, history: TalkId[], frozen: Sequence[] | undefined) => {
  const params = new URLSearchParams()
  panes.forEach((pane, i) => {
    const prefix = paramPrefix(i)
    const entries = pane.rules ?? []
    params.set(`${prefix}rules`, JSON.stringify(entries.map((entry) => entry.rule)))
    const disabled = entries.flatMap((entry, j) => (entry.enabled ? [] : [j]))
    if (disabled.length > 0) params.set(`${prefix}disabled`, JSON.stringify(disabled))
    if (pane.experiments.length > 0) params.set(`${prefix}experiments`, JSON.stringify(pane.experiments))
    const sequence = frozen?.[i]
    if (sequence) params.set(`${prefix}sequence`, JSON.stringify(sequence))
  })
  if (seeds.trim() !== '') params.set('seeds', seeds.trim())
  if (history.length > 0) params.set('history', JSON.stringify(history))
  const url = `${window.location.pathname}?${params}`
  if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', url)
}

const historyOf = (entries: Entry[]) => entries.flatMap(({ step }) => (step.talk ? [step.talk.id] : []))

const execute = async (call: Call, base: TalkId[], entries: Entry[]): Promise<Entry[]> => {
  const { trace } = await previewApi.preview({
    rules: call.rules,
    seed: call.seed,
    count: call.count,
    history: [...base, ...historyOf(entries)],
    experiments: call.experiments.length > 0 ? call.experiments : undefined,
  })
  return [...entries, ...trace.map((step) => ({ step, seed: call.seed }))]
}

const replay = ({ history, calls }: Sequence) =>
  calls.reduce<Promise<Entry[]>>((entries, call) => entries.then((previous) => execute(call, history, previous)), Promise.resolve([]))

const describeError = (error: unknown) =>
  error instanceof UnexpectedResponseError
    ? `${error.status}: ${JSON.stringify(error.body)}`
    : error instanceof Error
      ? error.message
      : String(error)

const isExhausted = (pane: Pane) => pane.entries.length > 0 && !pane.entries[pane.entries.length - 1].step.talk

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
  mismatch,
  focusRequest,
  ruleDiffs,
  otherExperiments,
}: {
  ruleDiffs: RuleDiff[] | undefined
  // The other compared config's experiments, to highlight differences.
  otherExperiments: Experiment[] | undefined
  base: TalkId[]
  mismatch: Mismatch | undefined
  focusRequest: FocusRequest | undefined
  pane: Pane
  label: string | undefined
  defaultRules: Rule[] | undefined
  byId: Map<TalkId, Talk>
  hoveredRule: Rule | undefined
  onHover: (rule: Rule | undefined) => void
  onChange: (pane: Pane) => void
  onRemove: (() => void) | undefined
  onSeed: (seed: number) => void
}) => {
  const { entries } = pane
  const rules = pane.rules ?? []
  const setRules = (next: RuleEntry[]) => onChange({ ...pane, rules: next })

  const updateRule = (index: number, entry: RuleEntry) => setRules(rules.map((r, i) => (i === index ? entry : r)))

  const moveRule = (from: number, to: number) => {
    const next = [...rules]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    setRules(next)
  }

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
        <h2>Rules</h2>
        <ol className="rules">
          {rules.map(({ rule, enabled }, i) => (
            <RuleEditor
              key={i}
              rule={rule}
              enabled={enabled}
              diff={ruleDiffs?.[i]}
              onToggle={(next) => updateRule(i, { rule, enabled: next })}
              onChange={(next) => updateRule(i, { rule: next, enabled })}
              onRemove={() => setRules(rules.filter((_, j) => j !== i))}
              onMoveUp={i > 0 ? () => moveRule(i, i - 1) : undefined}
              onMoveDown={i < rules.length - 1 ? () => moveRule(i, i + 1) : undefined}
              onHover={onHover}
              hovered={isHovered(rule, hoveredRule)}
            />
          ))}
        </ol>
        <div className="actions">
          <button className="secondary" onClick={() => setRules([...rules, { rule: newRule('require', false), enabled: true }])}>
            Add rule
          </button>
          <button className="secondary" onClick={() => defaultRules && setRules(toEntries(defaultRules))} disabled={!defaultRules}>
            Reset to defaults
          </button>
        </div>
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
        {base.length > 0 && entries.length > 0 && (
          <ol className="talks injected">
            {base.map((id, i) => {
              const talk = byId.get(id)
              return talk ? <TalkRow key={i} talk={talk} position={i + 1} /> : null
            })}
          </ol>
        )}
        <ol className="talks">
          {entries.map((entry, i) => (
            <StepView
              key={i}
              entry={entry}
              hoveredRule={hoveredRule}
              onHover={onHover}
              onSeed={onSeed}
              mismatch={mismatch && mismatch.position === entry.step.position ? mismatch : undefined}
              resultMismatch={mismatch?.resultPosition === entry.step.position}
              focusRequest={focusRequest}
            />
          ))}
        </ol>
        {isExhausted(pane) && <p className="meta">No talk matched, so the sequence ends here.</p>}
      </div>
    </div>
  )
}

export const Preview = ({ active }: { active: boolean }) => {
  const [initial] = useState(readUrl)
  const [defaultRules, setDefaultRules] = useState<Rule[]>()
  const [talks, setTalks] = useState<Talk[]>()
  const [panes, setPanes] = useState<Pane[]>(() =>
    initial.panes.map(({ rules, experiments }) => emptyPane(rules, experiments)),
  )
  const [history, setHistory] = useState<TalkId[]>(initial.history)
  // The history the current results were generated from. Shared by all panes.
  const [base, setBase] = useState<TalkId[]>(initial.panes[0].sequence?.history ?? [])
  const [seedText, setSeedText] = useState(initial.seeds)
  // The seed used by each call so far. Shared by all panes, so identical configs give identical results.
  const [callSeeds, setCallSeeds] = useState<number[]>([])
  const [crafting, setCrafting] = useState(false)
  const [frozen, setFrozen] = useState<Sequence[] | undefined>(() =>
    initial.panes.every((pane) => pane.sequence) ? initial.panes.map((pane) => pane.sequence!) : undefined,
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [hoveredRule, setHoveredRule] = useState<Rule>()
  const [mismatchOpen, setMismatchOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState<FocusRequest>()

  useEffect(() => {
    let active = true
    Promise.all([previewApi.getDefaultRules({}), previewApi.listTalks({})])
      .then(([{ rules }, { talks }]) => {
        if (active) {
          setDefaultRules(rules)
          setPanes((current) => current.map((pane) => ({ ...pane, rules: pane.rules ?? toEntries(rules) })))
          setTalks(talks)
        }
      })
      .catch((e) => active && setError(describeError(e)))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const sequences = initial.panes.map((pane) => pane.sequence)
    if (sequences.every((sequence) => !sequence)) return
    let active = true
    setLoading(true)
    Promise.all(sequences.map((sequence) => (sequence ? replay(sequence) : Promise.resolve(undefined))))
      .then((results) => {
        if (!active) return
        setPanes((current) =>
          current.map((pane, i) => {
            const sequence = sequences[i]
            const entries = results[i]
            return sequence && entries ? { ...pane, entries, calls: sequence.calls } : pane
          }),
        )
        const longest = sequences.reduce<Call[]>((acc, s) => (s && s.calls.length > acc.length ? s.calls : acc), [])
        setCallSeeds(longest.map((call) => call.seed))
      })
      .catch((e) => active && setError(describeError(e)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [initial])

  const allRulesLoaded = panes.every((pane) => pane.rules)

  useEffect(() => {
    if (active && allRulesLoaded) writeUrl(panes, seedText, history, frozen)
  }, [active, allRulesLoaded, panes, seedText, history, frozen])

  const seeds = parseSeeds(seedText)
  const byId = new Map((talks ?? []).map((talk) => [talk.id, talk]))
  const generated = panes.some((pane) => pane.entries.length > 0)
  const canContinue = panes.some((pane) => pane.entries.length > 0 && !isExhausted(pane))
  const comparing = panes.length > 1
  const comparable = comparing && panes.every((pane) => pane.entries.length > 0)
  const mismatch = comparable ? firstMismatch(panes[0].entries, panes[1].entries) : undefined
  const [rulesA, rulesB] = [panes[0]?.rules, panes[1]?.rules]
  const ruleDiffs = comparing && rulesA && rulesB ? diffRules(rulesA, rulesB) : undefined

  // Latest regeneration request per pane, so results of stale requests (e.g. while typing) are dropped.
  const regenerations = useRef<number[]>([])
  const regenerationCounter = useRef(0)
  const cancelRegenerations = () => {
    regenerations.current = []
  }

  // Replay the pane's calls (same history, seeds and counts) with its new config, so its results never go stale.
  // While frozen, the frozen sequence is updated too.
  const regenerate = (index: number, pane: Pane) => {
    const sequence = frozen?.[index] ?? (pane.calls.length > 0 ? { history: base, calls: pane.calls } : undefined)
    if (!sequence) return
    const next = withConfig(sequence, pane.rules ?? [], pane.experiments)
    const token = ++regenerationCounter.current
    regenerations.current[index] = token
    setError(undefined)
    replay(next)
      .then((entries) => {
        if (regenerations.current[index] !== token) return
        setPanes((current) => current.map((p, i) => (i === index ? { ...p, entries, calls: next.calls } : p)))
        setFrozen((current) => current?.map((s, i) => (i === index ? next : s)))
      })
      .catch((e) => regenerations.current[index] === token && setError(describeError(e)))
  }

  const run = async (count: number, fresh: boolean) => {
    if (!seeds || !allRulesLoaded) return
    const index = fresh ? 0 : callSeeds.length
    const seed = seeds.length === 0 ? randomSeed() : seeds[Math.min(index, seeds.length - 1)]
    setLoading(true)
    setError(undefined)
    setFrozen(undefined)
    cancelRegenerations()
    const nextBase = fresh ? history : base
    try {
      const results = await Promise.all(
        panes.map(async (pane) => {
          const start = fresh ? { ...pane, calls: [], entries: [] } : pane
          if (!fresh && (start.entries.length === 0 || isExhausted(start))) return undefined
          const call = { rules: enabledRules(start.rules ?? []), experiments: start.experiments, seed, count }
          const entries = await execute(call, nextBase, start.entries)
          return { calls: [...start.calls, call], entries }
        }),
      )
      setPanes((current) => current.map((pane, i) => (results[i] ? { ...pane, ...results[i] } : pane)))
      setBase(nextBase)
      setCallSeeds(fresh ? [seed] : [...callSeeds, seed])
    } catch (e) {
      setError(describeError(e))
    } finally {
      setLoading(false)
    }
  }

  const freeze = () => {
    setFrozen(panes.map((pane) => ({ history: base, calls: pane.calls })))
    setHistory(base)
    setSeedText(callSeeds.join(', '))
  }

  const updatePane = (index: number, pane: Pane) => {
    setPanes((current) => current.map((p, i) => (i === index ? pane : p)))
    const current = panes[index]
    if (pane.rules !== current?.rules || pane.experiments !== current?.experiments) regenerate(index, pane)
  }

  const compare = () => {
    cancelRegenerations()
    setFrozen(undefined)
    setPanes([...panes, { ...panes[panes.length - 1] }])
  }

  const removePane = (index: number) => {
    cancelRegenerations()
    setFrozen(undefined)
    setPanes(panes.filter((_, i) => i !== index))
  }

  return (
    <div
      className={`compare ${comparing ? 'comparing' : ''} ${mismatch ? (mismatch.resultPosition !== undefined ? 'results-differ' : 'trace-differs') : ''}`}
    >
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
          <p className="hint">One per call, comma-separated. The last one repeats.</p>
        </section>
        <section>
          <h2>History</h2>
          {history.length === 0 ? (
            <p className="hint">Empty. Generated talks start at position 1.</p>
          ) : (
            <ol className="history-list">
              {history.map((id, i) => (
                <li key={i}>{byId.get(id)?.title ?? id}</li>
              ))}
            </ol>
          )}
          <div className="actions">
            <button className="secondary" onClick={() => setCrafting(true)} disabled={!talks}>
              Craft history
            </button>
            <button className="secondary" onClick={() => setHistory([])} disabled={history.length === 0}>
              Clear
            </button>
          </div>
        </section>
      </div>
      <div className="toolbar">
        <button onClick={() => run(initialCount, true)} disabled={loading || !seeds || !allRulesLoaded}>
          Generate
        </button>
        <button onClick={() => run(1, false)} disabled={loading || !seeds || !canContinue}>
          {loading ? 'Loading...' : 'One more'}
        </button>
        <button className="secondary" onClick={freeze} disabled={loading || !generated || frozen !== undefined}>
          {frozen ? 'Frozen in URL' : 'Freeze'}
        </button>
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
            base={base}
            mismatch={mismatch}
            focusRequest={focusRequest}
            ruleDiffs={ruleDiffs?.[i]}
            otherExperiments={comparing ? panes[1 - i]?.experiments : undefined}
            label={comparing ? paneLabel(i) : undefined}
            defaultRules={defaultRules}
            byId={byId}
            hoveredRule={hoveredRule}
            onHover={setHoveredRule}
            onChange={(next) => updatePane(i, next)}
            onRemove={comparing && !loading ? () => removePane(i) : undefined}
            onSeed={(seed) => setSeedText(String(seed))}
          />
        ))}
      </div>
      {crafting && talks && (
        <CraftHistory talks={talks} history={history} onSave={setHistory} onClose={() => setCrafting(false)} />
      )}
    </div>
  )
}
