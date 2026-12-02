$version: "2.1"

namespace talks.api

use alloy#simpleRestJson

@simpleRestJson
service PreviewService {
    operations: [
        GetDefaultRules
        Preview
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

@error("client")
@httpError(400)
structure UnknownItem {
    @required
    itemId: ItemId
}
