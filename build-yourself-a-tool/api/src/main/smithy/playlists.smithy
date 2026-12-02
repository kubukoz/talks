$version: "2.1"

namespace talks.api

use alloy#discriminated
use alloy#simpleRestJson
use alloy#uuidFormat
use smithy4s.meta#adt

@simpleRestJson
service PlaylistService {
    operations: [
        CreatePlaylist
        ExtendPlaylist
    ]
}

@http(method: "POST", uri: "/api/playlists")
operation CreatePlaylist {
    input := with [Experimental] {}

    output := {
        @required
        playlistId: PlaylistId

        @required
        items: [PlaylistItem]
    }
}

@http(method: "POST", uri: "/api/playlists/{playlistId}/extend")
operation ExtendPlaylist {
    input := with [Experimental] {
        @required
        @httpLabel
        playlistId: PlaylistId
    }

    output := {
        item: PlaylistItem
    }

    errors: [
        PlaylistNotFound
    ]
}

@error("client")
@httpError(404)
structure PlaylistNotFound {
    @required
    playlistId: PlaylistId
}

@uuidFormat
string PlaylistId

string ItemId

/// Anything that can take a position in a playlist.
@adt
@discriminated("type")
union PlaylistItem {
    talk: Talk
    ad: Ad
}

@mixin
structure ItemFields {
    @required
    id: ItemId

    @required
    tags: [String]
}

structure Talk with [ItemFields] {
    @required
    conference: String

    @required
    title: String

    @required
    speakers: [Speaker]

    @required
    url: String

    @required
    durationSeconds: Integer

    @required
    thumbnailUrl: String

    abstract: String

    /// Not given yet, so there is no recording: the url leads to the conference's agenda.
    @required
    upcoming: Boolean = false
}

/// A promoted Scala library.
structure Ad with [ItemFields] {
    @required
    name: String

    /// Who publishes the library: the GitHub organization or user it lives under.
    @required
    author: String

    @required
    slogan: String

    @required
    logoUrl: String

    @required
    url: String
}

enum ItemKind {
    TALK = "talk"
    AD = "ad"
}

structure Speaker {
    @required
    name: String

    country: CountryCode

    gender: Gender
}

@alloy#openEnum
enum Gender {
    FEMALE = "female"
    MALE = "male"
}

@pattern("^[A-Z]{2}$")
string CountryCode
