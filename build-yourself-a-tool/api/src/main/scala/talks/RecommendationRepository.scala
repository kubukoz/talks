package talks

import cats.effect.IO
import cats.effect.Ref
import talks.api.ItemId
import talks.api.PlaylistId

trait RecommendationRepository {
  def create(playlistId: PlaylistId, items: List[ItemId]): IO[Unit]
  def get(playlistId: PlaylistId): IO[Option[List[ItemId]]]
  def append(playlistId: PlaylistId, item: ItemId): IO[Unit]
}

object RecommendationRepository {

  val inMemory: IO[RecommendationRepository] = Ref[IO].of(Map.empty[PlaylistId, List[ItemId]]).map {
    ref =>
      new RecommendationRepository {

        def create(playlistId: PlaylistId, items: List[ItemId]): IO[Unit] = ref.update(
          _.updated(playlistId, items)
        )

        def get(playlistId: PlaylistId): IO[Option[List[ItemId]]] = ref.get.map(_.get(playlistId))

        def append(playlistId: PlaylistId, item: ItemId): IO[Unit] = ref.update(
          _.updatedWith(playlistId)(_.map(_ :+ item))
        )

      }
  }

}
