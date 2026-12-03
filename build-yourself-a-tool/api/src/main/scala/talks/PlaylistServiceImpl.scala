package talks

import cats.effect.IO
import cats.effect.std.UUIDGen
import cats.syntax.all.*
import talks.api.CreatePlaylistOutput
import talks.api.Experiment
import talks.api.ExtendPlaylistOutput
import talks.api.ItemId
import talks.api.PlaylistId
import talks.api.PlaylistNotFound
import talks.api.PlaylistItem
import talks.api.PlaylistService

object PlaylistServiceImpl {

  private val playlistSize = 50

  def instance(
    using generator: PlaylistGenerator,
    items: ItemRepository,
    rules: RuleRepository,
    recommendations: RecommendationRepository,
    seeds: SeedGenerator,
  ): PlaylistService[IO] =
    new PlaylistService[IO] {

      def createPlaylist(experiments: Option[List[Experiment]]): IO[CreatePlaylistOutput] =
        for {
          playlistId <- UUIDGen.randomUUID[IO].map(PlaylistId(_))
          _ <- recommendations.create(playlistId)
          picked <- generate(
            playlistId,
            historyIds = Nil,
            count = playlistSize,
            experiments,
          )
        } yield CreatePlaylistOutput(playlistId, picked)

      def extendPlaylist(playlistId: PlaylistId, experiments: Option[List[Experiment]])
        : IO[ExtendPlaylistOutput] =
        for {
          history <- recommendations
            .get(playlistId)
            .flatMap(IO.fromOption(_)(PlaylistNotFound(playlistId)))
          picked <- generate(playlistId, history.map(_.itemId), count = 1, experiments)
        } yield ExtendPlaylistOutput(picked.headOption)

      // Each item is stored as soon as it's picked, with the seed of this generation.
      private def generate(
        playlistId: PlaylistId,
        historyIds: List[ItemId],
        count: Int,
        experiments: Option[List[Experiment]],
      ): IO[List[PlaylistItem]] =
        for {
          candidates <- items.getAll
          config <- rules.getAll
          seed <- seeds.next
          randomizer <- Randomizer.seeded(seed)
          byId = candidates.map(item => item.id -> item).toMap
          picked <- generator
            .generate(
              config,
              candidates,
              historyIds.flatMap(byId.get),
              count,
              randomizer,
              experiments.orEmpty.toSet,
            )
            .mapFilter(_.item)
            .evalTap(item => recommendations.append(playlistId, Recommendation(item.id, seed)))
            .compile
            .toList
        } yield picked

    }

}
