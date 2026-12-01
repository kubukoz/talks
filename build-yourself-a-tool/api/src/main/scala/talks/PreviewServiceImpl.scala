package talks

import cats.effect.IO
import cats.syntax.all.*
import talks.api.Experiment
import talks.api.GetDefaultRulesOutput
import talks.api.ListTalksOutput
import talks.api.PreviewOutput
import talks.api.PreviewService
import talks.api.Rule
import talks.api.TalkId
import talks.api.UnknownTalk

object PreviewServiceImpl {

  def instance(
    using generator: PlaylistGenerator,
    talks: TalkRepository,
    rules: RuleRepository,
  ): PreviewService[IO] =
    new PreviewService[IO] {

      def getDefaultRules(): IO[GetDefaultRulesOutput] = rules.getAll.map(GetDefaultRulesOutput(_))

      def listTalks(): IO[ListTalksOutput] = talks.getAll.map(ListTalksOutput(_))

      def preview(
        rules: List[Rule],
        seed: Long,
        count: Int,
        history: List[TalkId],
        experiments: Option[List[Experiment]],
      ): IO[PreviewOutput] =
        for {
          candidates <- talks.getAll
          byId = candidates.map(talk => talk.id -> talk).toMap
          historyTalks <- history.traverse(id => IO.fromOption(byId.get(id))(UnknownTalk(id)))
          randomizer <- Randomizer.seeded(seed)
          trace <- generator.generate(
            rules,
            candidates,
            historyTalks,
            count,
            randomizer,
            experiments.orEmpty.toSet,
          )
        } yield PreviewOutput(trace)

    }

}
