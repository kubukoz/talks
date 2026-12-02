package talks

import cats.effect.IO
import cats.syntax.all.*
import fs2.io.readClassLoaderResource
import smithy4s.Blob
import smithy4s.Schema
import smithy4s.json.Json
import talks.api.PlaylistItem
import talks.data.AdRecord
import talks.data.AdRecords
import talks.data.TalkRecord
import talks.data.TalkRecords

trait ItemRepository {
  def getAll: IO[List[PlaylistItem]]
}

object ItemRepository {

  private val conferences: List[(String, String)] = List(
    "scalar-2026" -> "Scalar 2026",
    "scala-days-2026" -> "Scala Days 2026",
    "art-of-scala-2026" -> "Art of Scala 2026",
  )

  private def readJson[A: Schema](path: String): IO[A] = readClassLoaderResource[IO](path)
    .compile
    .to(Array)
    .flatMap(bytes => IO.fromEither(Json.read[A](Blob(bytes))))

  private val talks: IO[List[PlaylistItem]] = conferences.flatTraverse { case (dir, conference) =>
    readJson[TalkRecords](s"$dir/talks.json").map(_.value.map(toTalk(dir, conference)))
  }

  private val ads: IO[List[PlaylistItem]] = readJson[AdRecords]("ads/ads.json").map(
    _.value.map(toAd)
  )

  val resources: IO[ItemRepository] = (talks, ads).mapN(_ ++ _).map { items =>
    new ItemRepository {
      val getAll: IO[List[PlaylistItem]] = IO.pure(items)
    }
  }

  private def toTalk(dir: String, conference: String)(record: TalkRecord): PlaylistItem.Talk =
    PlaylistItem.Talk(
      id = record.id,
      tags = record.tags,
      conference = conference,
      title = record.title,
      speakers = record.speakers,
      url = record.url,
      durationSeconds = record.durationSeconds,
      thumbnailUrl = s"/api/thumbnails/$dir/${record.thumbnail}",
      _abstract = record._abstract,
      upcoming = record.upcoming.getOrElse(false),
    )

  private def toAd(record: AdRecord): PlaylistItem.Ad = PlaylistItem.Ad(
    id = record.id,
    tags = record.tags,
    name = record.name,
    author = record.author,
    slogan = record.slogan,
    logoUrl = s"/api/thumbnails/ads/${record.logo}",
    url = record.url,
  )

}
