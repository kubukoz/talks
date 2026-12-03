$version: "2.1"

namespace talks.api

use alloy#simpleRestJson
use org.polyvariant.smithy.ts#lossless

@simpleRestJson
service PreviewService {
    operations: [
        GetDefaultRules
        Preview
        FindAllSeeds
    ]
}

@readonly
@http(method: "GET", uri: "/api/preview/default-rules")
operation GetDefaultRules {
    input := {}

    output := {
        @required
        rules: RuleSet
    }
}

@http(method: "POST", uri: "/api/preview")
operation Preview {
    input := with [Experimental] {
        @required
        rules: RuleSet

        @required
        @lossless
        seed: Long

        @required
        @range(min: 1)
        count: Integer = 5

        @required
        history: [ItemId] = []
    }

    output := {
        @required
        trace: [GenerationStep]
    }

    errors: [
        UnknownItem
    ]
}

/// The seeds a production playlist was generated with.
@readonly
@http(method: "GET", uri: "/api/preview/playlists/{playlistId}/seeds")
operation FindAllSeeds {
    input := {
        @required
        @httpLabel
        playlistId: PlaylistId
    }

    output := {
        @required
        seeds: Seeds
    }

    errors: [
        PlaylistNotFound
    ]
}

/// One for each item, in order. Items picked by the same generation share a seed.
list Seeds {
    @lossless
    member: Long
}

@error("client")
@httpError(400)
structure UnknownItem {
    @required
    itemId: ItemId
}
