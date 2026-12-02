package talks

import cats.effect.IO
import cats.effect.std.UUIDGen
import cats.syntax.all.*
import talks.api.CreatePlaylistOutput
import talks.api.Experiment
import talks.api.ExtendPlaylistOutput
import talks.api.PlaylistId
import talks.api.PlaylistNotFound
import talks.api.PlaylistService

object PlaylistServiceImpl {

  private val playlistSize = 50

  def instance(
    using generator: PlaylistGenerator,
    items: ItemRepository,
    rules: RuleRepository,
    recommendations: RecommendationRepository,
    randomizer: Randomizer,
  ): PlaylistService[IO] =
    new PlaylistService[IO] {

      def createPlaylist(experiments: Option[List[Experiment]]): IO[CreatePlaylistOutput] =
        for {
          playlistId <- UUIDGen.randomUUID[IO].map(PlaylistId(_))
          candidates <- items.getAll
          config <- rules.getAll
          steps <- generator.generate(
            config,
            candidates,
            history = Nil,
            count = playlistSize,
            randomizer,
            experiments.orEmpty.toSet,
          )
          picked = steps.flatMap(_.item)
          _ <- recommendations.create(playlistId, picked.map(_.id))
        } yield CreatePlaylistOutput(playlistId, picked)

      def extendPlaylist(playlistId: PlaylistId, experiments: Option[List[Experiment]])
        : IO[ExtendPlaylistOutput] =
        for {
          historyIds <- recommendations
            .get(playlistId)
            .flatMap(IO.fromOption(_)(PlaylistNotFound(playlistId)))
          candidates <- items.getAll
          config <- rules.getAll
          byId = candidates.map(item => item.id -> item).toMap
          steps <- generator.generate(
            config,
            candidates,
            historyIds.flatMap(byId.get),
            count = 1,
            randomizer,
            experiments.orEmpty.toSet,
          )
          picked = steps.flatMap(_.item)
          _ <- picked.traverse_(item => recommendations.append(playlistId, item.id))
        } yield ExtendPlaylistOutput(picked.headOption)

    }

}
