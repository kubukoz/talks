package talks

import cats.effect.IO
import cats.effect.Ref
import talks.api.ItemId
import talks.api.PlaylistId

// The seed is that of the generation that picked the item.
final case class Recommendation(itemId: ItemId, seed: Long)

trait RecommendationRepository {
  def create(playlistId: PlaylistId): IO[Unit]
  def get(playlistId: PlaylistId): IO[Option[List[Recommendation]]]
  def append(playlistId: PlaylistId, recommendation: Recommendation): IO[Unit]
}

object RecommendationRepository {

  val inMemory: IO[RecommendationRepository] = Ref[IO]
    .of(Map.empty[PlaylistId, List[Recommendation]])
    .map { ref =>
      new RecommendationRepository {

        def create(playlistId: PlaylistId): IO[Unit] = ref.update(_.updated(playlistId, Nil))

        def get(playlistId: PlaylistId): IO[Option[List[Recommendation]]] = ref.get.map(
          _.get(playlistId)
        )

        def append(playlistId: PlaylistId, recommendation: Recommendation): IO[Unit] = ref.update(
          _.updatedWith(playlistId)(_.map(_ :+ recommendation))
        )

      }
    }

}
