$version: "2.1"

namespace talks.data

use talks.api#ItemId
use talks.api#Speaker

structure TalkRecord {
    @required
    id: ItemId

    @required
    title: String

    @required
    speakers: [Speaker]

    @required
    url: String

    @required
    durationSeconds: Integer

    @required
    thumbnail: String

    abstract: String

    @required
    tags: [String]
}

list TalkRecords {
    member: TalkRecord
}

structure AdRecord {
    @required
    id: ItemId

    @required
    name: String

    /// Who publishes the library: the GitHub organization or user it lives under.
    @required
    author: String

    @required
    slogan: String

    @required
    logo: String

    @required
    url: String

    @required
    tags: [String]
}

list AdRecords {
    member: AdRecord
}
