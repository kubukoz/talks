// Turns "// [!code ++]" and "// [!code --]" line endings into diff lines.
const marker = /\s*\/\/ \[!code (\+\+|--)\]\s*$/

const diffLines = {
  name: 'diff-lines',
  preprocess(this: any, code: string) {
    this.meta.diffs = code.split('\n').map((line) => line.match(marker)?.[1])
    return code.split('\n').map((line) => line.replace(marker, '')).join('\n')
  },
  line(this: any, node: any, line: number) {
    const diff = this.meta.diffs?.[line - 1]
    if (diff) this.addClassToHast(node, ['diff', diff === '++' ? 'add' : 'remove'])
  },
}

export default () => ({ theme: 'github-light', transformers: [diffLines] })
