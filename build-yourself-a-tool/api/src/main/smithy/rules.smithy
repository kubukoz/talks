$version: "2.1"

namespace talks.api

use smithy4s.meta#adt

@adt
union Rule {
    noRepeats: NoRepeats
    require: Requirement
    spacing: Spacing
    conditional: Conditional
    halt: Halt
    allowAll: AllowAll
    onlyAfter: OnlyAfter
    atLeastOneIn: AtLeastOneIn
    differentSpeakers: DifferentSpeakers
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

/// A talk can't share a speaker with the talk before it. Ads in between don't break the run, and ads are never rejected.
structure DifferentSpeakers with [Skippable] {}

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

/// When the previous item matches `previous`, continues with the `matched` rules; otherwise (also when nothing has
/// played yet) with the `otherwise` rules. The rules after this one follow, unless a halt stops them.
structure Conditional {
    @required
    previous: ItemPredicate

    @required
    matched: Rules

    @required
    otherwise: Rules
}

/// Stops evaluation: no rule after this one is evaluated, including those outside of the conditional it's in.
structure Halt {}

/// Allows every item, so evaluation moves on to the next rule.
structure AllowAll {}

/// Among any `n` consecutive items of this kind, at least one matches `item`: when the last `n - 1` items of
/// this kind (ads and talks are counted separately) had no match, the next one must match. Otherwise it does nothing.
structure AtLeastOneIn with [Skippable] {
    @required
    @range(min: 1)
    n: Integer

    @required
    item: ItemPredicate
}

/// Items matching `item` are rejected until an item matching `after` has played; from then on it does nothing.
structure OnlyAfter with [Skippable] {
    @required
    after: ItemPredicate

    @required
    item: ItemPredicate
}

union ItemPredicate {
    kind: ItemKind

    speakerCountry: CountryCode

    /// A talk with a speaker of this gender.
    speakerGender: Gender

    hasTag: String

    conference: String

    maxDurationSeconds: Integer

    /// A talk with a speaker of this name.
    speaker: String

    /// An ad for a library by this author.
    author: String
}
