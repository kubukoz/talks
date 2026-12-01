$version: "2.1"

namespace talks.api

structure GenerationStep {
    @required
    position: Integer

    item: PlaylistItem

    @required
    evaluation: Evaluation

    @required
    durationNanos: Long
}

structure Evaluation {
    @required
    matching: [PlaylistItem]

    @required
    rules: [RuleEvaluation]
}

structure RuleEvaluation {
    @required
    rule: Rule

    @required
    outcome: RuleOutcome

    @required
    matchedBefore: Integer

    @required
    matchedAfter: Integer

    @required
    rejected: [PlaylistItem]

    @required
    durationNanos: Long

    @required
    logs: [String]

    @required
    context: RuleContext

    satisfiesPredicate: Boolean
}

map RuleContext {
    key: String
    value: Document
}

enum RuleOutcome {
    APPLIED
    SKIPPED
    INACTIVE
}
