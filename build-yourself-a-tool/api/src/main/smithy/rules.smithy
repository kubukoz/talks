$version: "2.1"

namespace talks.api

use smithy4s.meta#adt

@adt
union Rule {
    noRepeats: NoRepeats
    require: Requirement
    spacing: Spacing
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
}

union ItemPredicate {
    kind: ItemKind
    speakerCountry: CountryCode
    hasTag: String
    conference: String
    maxDurationSeconds: Integer
}
