package talks

import cats.effect.IO
import cats.syntax.all.*
import talks.api.Evaluation
import talks.api.Experiment
import talks.api.GenerationStep
import talks.api.ItemKind
import talks.api.PlaylistItem
import talks.api.RuleSet

trait PlaylistGenerator {

  def generate(
    config: RuleSet,
    candidates: List[PlaylistItem],
    history: List[PlaylistItem],
    count: Int,
    randomizer: Randomizer,
    experiments: Set[Experiment],
  ): IO[List[GenerationStep]]

}

object PlaylistGenerator {

  private final case class State(
    history: List[PlaylistItem],
    steps: List[GenerationStep],
    remaining: Int,
  )

  def instance(
    using engine: RuleEngine
  ): PlaylistGenerator =
    new PlaylistGenerator {

      def generate(
        config: RuleSet,
        candidates: List[PlaylistItem],
        history: List[PlaylistItem],
        count: Int,
        randomizer: Randomizer,
        experiments: Set[Experiment],
      ): IO[List[GenerationStep]] = {
        val (talks, ads) = candidates.partitionEither {
          case talk: PlaylistItem.Talk => talk.asLeft
          case ad: PlaylistItem.Ad     => ad.asRight
        }

        // Evaluates one rule set and picks from what it leaves, annotating the rules with whether the pick satisfies them.
        def attempt(kind: ItemKind, history: List[PlaylistItem])
          : IO[(Evaluation, Option[PlaylistItem])] = {
          val (rules, pool) =
            kind match {
              case ItemKind.TALK => (config.talks, talks)
              case ItemKind.AD   => (config.ads, ads)
            }

          engine.evaluate(kind, rules, pool, history, experiments).flatMap {
            (evaluation, matching) =>
              matching
                .match {
                  case Nil      => IO.pure(none[PlaylistItem])
                  case matching => randomizer.elementOf(matching).map(_.some)
                }
                .map { pick =>
                  val annotated =
                    pick.fold(evaluation) { picked =>
                      evaluation.copy(rules = evaluation.rules.map { ruleEvaluation =>
                        ruleEvaluation.copy(satisfiesPredicate =
                          engine.satisfiesPredicate(ruleEvaluation.rule, picked)
                        )
                      })
                    }

                  (annotated, pick)
                }
          }
        }

        // An ad can only follow a talk: then the ad rules get the first go, and the talk rules only run if they pick nothing.
        def pickNext(history: List[PlaylistItem]): IO[(List[Evaluation], Option[PlaylistItem])] = {
          val afterTalk = history.lastOption.exists(_.isInstanceOf[PlaylistItem.Talk])

          val ad =
            if (afterTalk)
              attempt(ItemKind.AD, history).map { case (evaluation, pick) =>
                (List(evaluation), pick)
              }
            else
              IO.pure((Nil, none[PlaylistItem]))

          ad.flatMap {
            case (evaluations, Some(picked)) => IO.pure((evaluations, picked.some))
            case (evaluations, None)         =>
              attempt(ItemKind.TALK, history).map { case (evaluation, pick) =>
                (evaluations :+ evaluation, pick)
              }
          }
        }

        State(history, steps = Nil, remaining = count).tailRecM { state =>
          if (state.remaining <= 0) {
            IO.pure(state.steps.reverse.asRight[State])
          } else {
            pickNext(state.history).timed.map { case (elapsed, (evaluations, item)) =>
              val step = GenerationStep(
                position = state.history.size + 1,
                item = item,
                evaluations = evaluations,
                durationNanos = elapsed.toNanos,
              )

              item match {
                case None       => (step :: state.steps).reverse.asRight[State]
                case Some(next) =>
                  State(state.history :+ next, step :: state.steps, state.remaining - 1)
                    .asLeft[List[GenerationStep]]
              }
            }
          }
        }
      }

    }

}
