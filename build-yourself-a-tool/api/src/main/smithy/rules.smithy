$version: "2.1"

namespace talks.api

use smithy4s.meta#adt

@adt
union Rule {
    noRepeats: NoRepeats
    require: Requirement
    spacing: Spacing
    every: Every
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

/// An item matching `item` takes every `n`th position, and no other position.
/// It only ever replaces another item: a slot with no matching item gets another one,
/// and a slot with nothing else left ends the playlist instead of showing a matching item.
structure Every with [Skippable] {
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
