package talks

import cats.effect.IO
import cats.syntax.all.*
import talks.api.Experiment
import talks.api.FindAllSeedsOutput
import talks.api.GetDefaultRulesOutput
import talks.api.ItemId
import talks.api.PlaylistId
import talks.api.PlaylistNotFound
import talks.api.PreviewOutput
import talks.api.PreviewService
import talks.api.RuleSet
import talks.api.UnknownItem

object PreviewServiceImpl {

  def instance(
    using generator: PlaylistGenerator,
    items: ItemRepository,
    rules: RuleRepository,
    recommendations: RecommendationRepository,
  ): PreviewService[IO] =
    new PreviewService[IO] {

      def getDefaultRules(): IO[GetDefaultRulesOutput] = rules.getAll.map(GetDefaultRulesOutput(_))

      def preview(
        rules: RuleSet,
        seed: Long,
        count: Int,
        history: List[ItemId],
        experiments: Option[List[Experiment]],
      ): IO[PreviewOutput] =
        for {
          candidates <- items.getAll
          byId = candidates.map(item => item.id -> item).toMap
          historyItems <- history.traverse(id => IO.fromOption(byId.get(id))(UnknownItem(id)))
          randomizer <- Randomizer.seeded(seed)
          trace <- generator
            .generate(
              rules,
              candidates,
              historyItems,
              count,
              randomizer,
              experiments.orEmpty.toSet,
            )
            .compile
            .toList
        } yield PreviewOutput(trace)

      def findAllSeeds(playlistId: PlaylistId): IO[FindAllSeedsOutput] = recommendations
        .get(playlistId)
        .flatMap(IO.fromOption(_)(PlaylistNotFound(playlistId)))
        .map(stored => FindAllSeedsOutput(stored.map(_.seed)))

    }

}
