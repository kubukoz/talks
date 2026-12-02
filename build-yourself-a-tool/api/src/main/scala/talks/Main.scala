package talks

import cats.effect.IO
import cats.effect.IOApp
import cats.syntax.all.*
import org.http4s.ember.server.EmberServerBuilder
import org.http4s.server.Router
import org.http4s.server.staticcontent.resourceServiceBuilder
import smithy4s.http4s.SimpleRestJsonBuilder
import talks.api.CountryCode
import talks.api.ItemKind
import talks.api.ItemPredicate
import talks.api.Rule
import talks.api.RuleSet

object Main extends IOApp.Simple {

  def run: IO[Unit] = {
    for {
      given ItemRepository <- ItemRepository.resources.toResource
      given RuleRepository = RuleRepository.const(
        RuleSet(
          talks = List(
            Rule.Requirement(ItemPredicate.maxDurationSeconds(30 * 60)),
            Rule.NoRepeats(skippable = true),
            Rule.Spacing(2, ItemPredicate.hasTag("ai"), skippable = true),
            Rule.Spacing(3, ItemPredicate.speakerCountry(CountryCode("PL")), skippable = true),
          ),
          ads = List(
            Rule.NoRepeats(),
            Rule.Spacing(5, ItemPredicate.kind(ItemKind.AD), offset = Some(5)),
          ),
        )
      )
      given RecommendationRepository <- RecommendationRepository.inMemory.toResource
      given Randomizer <- Randomizer.secure.toResource
      given RuleEngine = RuleEngine.instance
      given PlaylistGenerator = PlaylistGenerator.instance
      playlistRoutes <- SimpleRestJsonBuilder.routes(PlaylistServiceImpl.instance).resource
      previewRoutes <- SimpleRestJsonBuilder.routes(PreviewServiceImpl.instance).resource
      _ <-
        EmberServerBuilder
          .default[IO]
          .withHttpApp(
            Router(
              "/api/thumbnails" -> resourceServiceBuilder[IO]("/").toRoutes,
              "/" -> (playlistRoutes <+> previewRoutes),
            ).orNotFound
          )
          .build
    } yield ()
  }.useForever

}
