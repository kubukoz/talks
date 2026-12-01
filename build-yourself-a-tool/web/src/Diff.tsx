// Side-by-side diff in the spirit of delta: changed lines are tinted, and within a pair of changed lines
// the tokens that actually differ are emphasized. Optionally syntax-highlights JSON.

type Op = { kind: 'same' | 'del' | 'add'; a?: number; b?: number }

// Longest-common-subsequence diff. Inputs here are small (a few dozen lines or tokens), so O(n*m) is fine.
const diffSeq = <A,>(a: A[], b: A[]): Op[] => {
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const ops: Op[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) ops.push({ kind: 'same', a: i++, b: j++ })
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) ops.push({ kind: 'del', a: i++ })
    else ops.push({ kind: 'add', b: j++ })
  }
  while (i < n) ops.push({ kind: 'del', a: i++ })
  while (j < m) ops.push({ kind: 'add', b: j++ })
  return ops
}

const tokenPattern = /"(?:[^"\\]|\\.)*"?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\s+|[{}[\]:,]|[^\s"{}[\]:,]+/g

const tokenize = (line: string) => line.match(tokenPattern) ?? []

type Token = { text: string; emph: boolean }

type LineKind = 'same' | 'del' | 'add'

type Line = { kind: LineKind; tokens: Token[] }

const plain = (kind: LineKind, line: string): Line => ({ kind, tokens: [{ text: line, emph: false }] })

const significant = (tokens: string[]) => tokens.filter((token) => token.trim() !== '')

// Share of tokens two lines have in common, 0..1.
const similarity = (a: string, b: string) => {
  const [ta, tb] = [significant(tokenize(a)), significant(tokenize(b))]
  if (ta.length + tb.length === 0) return 1
  const common = diffSeq(ta, tb).filter((op) => op.kind === 'same').length
  return (2 * common) / (ta.length + tb.length)
}

const minSimilarity = 0.4

const diffTokens = (ra: string, rb: string): [Line, Line] => {
  const [ta, tb] = [tokenize(ra), tokenize(rb)]
  const emphA = new Array<boolean>(ta.length).fill(false)
  const emphB = new Array<boolean>(tb.length).fill(false)
  for (const op of diffSeq(ta, tb)) {
    if (op.kind === 'del') emphA[op.a!] = true
    if (op.kind === 'add') emphB[op.b!] = true
  }
  const visible = (text: string, emph: boolean) => emph && text.trim() !== ''
  return [
    { kind: 'del', tokens: ta.map((text, i) => ({ text, emph: visible(text, emphA[i]) })) },
    { kind: 'add', tokens: tb.map((text, i) => ({ text, emph: visible(text, emphB[i]) })) },
  ]
}

// Within a hunk, pair each removed line with the most similar added line (keeping order), and diff paired
// lines token by token. Lines without a similar enough partner are shown as wholly removed or added.
const pairLines = (removed: string[], added: string[]): [Line[], Line[]] => {
  const n = removed.length
  const m = added.length
  const sim = removed.map((a) => added.map((b) => similarity(a, b)))
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const paired = sim[i][j] >= minSimilarity ? sim[i][j] + best[i + 1][j + 1] : 0
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], paired)
    }
  const left: Line[] = []
  const right: Line[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (sim[i][j] >= minSimilarity && best[i][j] === sim[i][j] + best[i + 1][j + 1]) {
      const [l, r] = diffTokens(removed[i++], added[j++])
      left.push(l)
      right.push(r)
    } else if (best[i][j] === best[i + 1][j]) left.push(plain('del', removed[i++]))
    else right.push(plain('add', added[j++]))
  }
  while (i < n) left.push(plain('del', removed[i++]))
  while (j < m) right.push(plain('add', added[j++]))
  return [left, right]
}

const diffSides = (a: string, b: string): [Line[], Line[]] => {
  const [la, lb] = [a.split('\n'), b.split('\n')]
  const left: Line[] = []
  const right: Line[] = []
  let removed: string[] = []
  let added: string[] = []
  const flush = () => {
    const [l, r] = pairLines(removed, added)
    left.push(...l)
    right.push(...r)
    removed = []
    added = []
  }
  for (const op of diffSeq(la, lb)) {
    if (op.kind === 'del') removed.push(la[op.a!])
    else if (op.kind === 'add') added.push(lb[op.b!])
    else {
      flush()
      left.push(plain('same', la[op.a!]))
      right.push(plain('same', lb[op.b!]))
    }
  }
  flush()
  return [left, right]
}

const jsonClass = (tokens: Token[], i: number) => {
  const text = tokens[i].text
  if (text.startsWith('"')) {
    const next = tokens.slice(i + 1).find((token) => token.text.trim() !== '')
    return next?.text === ':' ? 'json-key' : 'json-string'
  }
  if (/^-?\d/.test(text)) return 'json-number'
  if (text === 'true' || text === 'false' || text === 'null') return 'json-literal'
  if (/^[{}[\]:,]$/.test(text)) return 'json-punct'
  return ''
}

// Re-split plain lines so JSON highlighting applies to unchanged and wholly added/removed lines too.
const retokenize = (line: Line): Token[] =>
  line.tokens.length === 1 && !line.tokens[0].emph ? tokenize(line.tokens[0].text).map((text) => ({ text, emph: false })) : line.tokens

const LinesView = ({ lines, json }: { lines: Line[]; json: boolean }) => (
  <pre className="diff">
    {lines.map((line, i) => {
      const tokens = json ? retokenize(line) : line.tokens
      return (
        <div key={i} className={`line ${line.kind}`}>
          {tokens.map((token, j) => {
            const className = `${json ? jsonClass(tokens, j) : ''} ${token.emph ? 'emph' : ''}`.trim()
            return className ? (
              <span key={j} className={className}>
                {token.text}
              </span>
            ) : (
              token.text
            )
          })}
          {line.tokens.every((token) => token.text === '') && ' '}
        </div>
      )
    })}
  </pre>
)

export const DiffCells = ({ a, b, json }: { a: string; b: string; json: boolean }) => {
  const [left, right] = diffSides(a, b)
  const side = (text: string, lines: Line[]) =>
    text === '' ? <span className="hint">(empty)</span> : <LinesView lines={lines} json={json} />
  return (
    <>
      <td>{side(a, left)}</td>
      <td>{side(b, right)}</td>
    </>
  )
}
