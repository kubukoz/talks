$version: "2.1"

namespace talks.api

/// Opt-in behaviour changes, sent as a comma-separated `x-experiments` header,
/// e.g. `x-experiments: never-skippable`.
@mixin
structure Experimental {
    @httpHeader("x-experiments")
    experiments: Experiments
}

list Experiments {
    member: Experiment
}

enum Experiment {
    /// Rules ignore their `skippable` flag, as if it were always false.
    NEVER_SKIPPABLE = "never-skippable"
}
