$version: "2.1"

namespace talks.api

structure GenerationStep {
    @required
    position: Integer

    item: PlaylistItem

    /// The rule sets tried for this position, in order: the ad rules (only after a talk), then the talk rules if no ad was picked.
    @required
    evaluations: [Evaluation]

    /// How many items the randomizer picked from: what the rule set that made the pick left over.
    /// Zero when nothing matched and the sequence ends here.
    @required
    pickedFrom: Integer

    @required
    durationNanos: Long
}

structure Evaluation {
    /// Which rule set was evaluated.
    @required
    kind: ItemKind

    @required
    matching: [ItemRef]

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
    rejected: [ItemRef]

    /// The attributes of each candidate this rule looked at to decide.
    @required
    attributes: ItemAttributes

    @required
    durationNanos: Long

    @required
    logs: [String]

    @required
    context: RuleContext

    satisfiesPredicate: Boolean
}

list ItemAttributes {
    member: ItemAttribute
}

enum ItemAttribute {
    ID = "id"
    KIND = "kind"
    TAGS = "tags"
    SPEAKER = "speaker"
    CONFERENCE = "conference"
    DURATION = "duration"
    AUTHOR = "author"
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

/// Enough to name an item in the trace. Anything more is fetched by id when needed.
structure ItemRef {
    @required
    id: ItemId

    @required
    title: String
}
