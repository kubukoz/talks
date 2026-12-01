$version: "2.1"

namespace talks.api

use smithy4s.meta#adt

@adt
union Rule {
    noRepeats: NoRepeats
    require: Requirement
    spacing: Spacing
}

/// The rules for each kind of item. After a talk, the ad rules pick an ad if they can;
/// otherwise the talk rules pick a talk, and if they can't, the playlist ends.
structure RuleSet {
    @required
    talks: Rules

    @required
    ads: Rules
}

list Rules {
    member: Rule
}

@mixin
structure Skippable {
    @required
    skippable: Boolean = false
}

structure NoRepeats with [Skippable] {}

structure Requirement with [Skippable] {
    @required
    item: ItemPredicate
}

structure Spacing with [Skippable] {
    @required
    @range(min: 1)
    n: Integer

    @required
    item: ItemPredicate

    /// The position the first match is due at. Without it, spacing starts once a match has been played.
    @range(min: 1)
    offset: Integer
}

union ItemPredicate {
    kind: ItemKind
    speakerCountry: CountryCode
    hasTag: String
    conference: String
    maxDurationSeconds: Integer
}
