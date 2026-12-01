package talks

import cats.Monoid
import cats.Semigroup
import cats.data.Chain
import cats.data.Writer
import cats.effect.IO
import cats.syntax.all.*
import hearth.kindlings.catsderivation.extensions.*
import smithy4s.Document
import talks.api.Evaluation
import talks.api.Experiment
import talks.api.ItemKind
import talks.api.ItemPredicate
import talks.api.PlaylistItem
import talks.api.Rule
import talks.api.RuleEvaluation
import talks.api.RuleOutcome

trait RuleEngine {

  def evaluate(
    rules: List[Rule],
    candidates: List[PlaylistItem],
    history: List[PlaylistItem],
    experiments: Set[Experiment],
  ): IO[Evaluation]

  def satisfiesPredicate(rule: Rule, item: PlaylistItem): Option[Boolean]
}

object RuleEngine {

  val instance: RuleEngine =
    new RuleEngine {

      def evaluate(
        rules: List[Rule],
        candidates: List[PlaylistItem],
        history: List[PlaylistItem],
        experiments: Set[Experiment],
      ): IO[Evaluation] = {
        val position = history.size + 1
        val neverSkippable = experiments.contains(Experiment.NEVER_SKIPPABLE)

        def evaluateRule(rule: Rule, remaining: List[PlaylistItem])
          : IO[(List[PlaylistItem], RuleEvaluation)] =
          IO(applyRule(rule, remaining, history, position).run).timed.map {
            case (elapsed, (diagnostics, split)) =>
              val (matched, rejected) = split.getOrElse((remaining, Nil))
              val skippable = rule.skippable && !neverSkippable
              val skipOverridden = rule.skippable && neverSkippable && split.exists(_._1.isEmpty)

              val outcome =
                split match {
                  case None                        => RuleOutcome.INACTIVE
                  case Some((Nil, _)) if skippable => RuleOutcome.SKIPPED
                  case Some(_)                     => RuleOutcome.APPLIED
                }

              val logs =
                diagnostics.logs.toList ++ Option.when(skipOverridden)(
                  "Would have been skipped, but the never-skippable experiment is on"
                )

              val evaluation = RuleEvaluation(
                rule = rule,
                outcome = outcome,
                matchedBefore = remaining.size,
                matchedAfter = matched.size,
                rejected = rejected,
                durationNanos = elapsed.toNanos,
                logs = logs,
                context = diagnostics.context,
              )

              val next =
                if (outcome == RuleOutcome.SKIPPED)
                  remaining
                else
                  matched

              (next, evaluation)
          }

        // Once no candidates are left, later rules can't change the outcome, so evaluation stops there.
        (rules, candidates, List.empty[RuleEvaluation]).tailRecM {
          case (Nil, remaining, evaluations) =>
            IO.pure(Evaluation(matching = remaining, rules = evaluations.reverse).asRight)

          case (rule :: rest, remaining, evaluations) =>
            evaluateRule(rule, remaining).map {
              case (Nil, evaluation) if rest.nonEmpty =>
                val stopped = evaluation.copy(logs =
                  evaluation.logs :+ s"No candidates left, so the remaining ${rest.size} rule(s) are not evaluated"
                )
                Evaluation(matching = Nil, rules = (stopped :: evaluations).reverse).asRight

              case (next, evaluation) => (rest, next, evaluation :: evaluations).asLeft
            }
        }
      }

      def satisfiesPredicate(rule: Rule, item: PlaylistItem): Option[Boolean] = predicateOf(rule)
        .map(
          satisfies(_, item)
        )

    }

  private given Semigroup[Document] = Semigroup.last

  private final case class Diagnostics(logs: Chain[String], context: Map[String, Document])
    derives Monoid

  private type Logged[A] = Writer[Diagnostics, A]

  private def log(message: String): Logged[Unit] = Writer.tell(
    Diagnostics(Chain.one(message), Map.empty)
  )

  private def context(entries: (String, Document)*): Logged[Unit] = Writer.tell(
    Diagnostics(Chain.empty, entries.toMap)
  )

  private def number(value: Int): Document = Document.DNumber(BigDecimal(value))

  private def applyRule(
    rule: Rule,
    candidates: List[PlaylistItem],
    history: List[PlaylistItem],
    position: Int,
  ): Logged[Option[(List[PlaylistItem], List[PlaylistItem])]] = {
    def expect(predicate: ItemPredicate, expected: Boolean)
      : Logged[Option[(List[PlaylistItem], List[PlaylistItem])]] = {
      val (matching, other) = candidates.partition(satisfies(predicate, _))
      val (kept, rejected) =
        if (expected)
          (matching, other)
        else
          (other, matching)

      context(
        "mustSatisfy" -> Document.DBoolean(expected),
        "satisfyingCandidates" -> number(matching.size),
      ) *>
        log(s"Position $position needs an item that ${describe(predicate, expected)}")
          .as((kept, rejected).some)
    }

    rule match {
      case Rule.NoRepeats(_) =>
        val seen = history.map(_.id).toSet
        val (fresh, repeats) = candidates.partition(item => !seen(item.id))
        context("alreadyPlayed" -> number(seen.size)).as((fresh, repeats).some)

      case Rule.Requirement(predicate, _) => expect(predicate, true)

      case Rule.Every(n, predicate, _) =>
        val slot = position % n == 0
        val (matching, other) = candidates.partition(satisfies(predicate, _))

        val (kept, rejected, message) =
          if (!slot)
            (
              other,
              matching,
              s"Position $position is not a slot, so it needs an item that ${describe(predicate, false)}",
            )
          else if (other.isEmpty)
            // A matching item only ever takes the place of another one, so with nothing to replace, nothing is picked.
            (
              Nil,
              matching,
              s"Position $position is a slot, but nothing is left for a matching item to replace",
            )
          else if (matching.isEmpty)
            (
              other,
              Nil,
              s"Position $position is a slot, but no item ${describe(predicate, true)}, so another one takes it",
            )
          else
            (
              matching,
              other,
              s"Position $position is a slot, so it needs an item that ${describe(predicate, true)}",
            )

        context(
          "slot" -> Document.DBoolean(slot),
          "satisfyingCandidates" -> number(matching.size),
        ) *>
          log(message).as((kept, rejected).some)

      case Rule.Spacing(n, predicate, _) =>
        history.lastIndexWhere(satisfies(predicate, _)) match {
          case -1 =>
            log(
              s"No earlier item ${describe(predicate, true)}, so spacing starts once one is played"
            )
              .as(None)
          case lastIndex =>
            val lastPosition = lastIndex + 1
            val distance = position - lastPosition
            val due = distance >= n

            context("lastMatchPosition" -> number(lastPosition), "distance" -> number(distance)) *>
              log(
                if (distance > n)
                  s"Overdue: last match at position $lastPosition is $distance back, more than $n"
                else if (due)
                  s"Due: last match at position $lastPosition is exactly $n back"
                else
                  s"Too soon: last match at position $lastPosition is only $distance back, needs $n"
              ) *>
              expect(predicate, due)
        }
    }
  }

  private def predicateOf(rule: Rule): Option[ItemPredicate] =
    rule match {
      case Rule.NoRepeats(_)              => None
      case Rule.Requirement(predicate, _) => Some(predicate)
      case Rule.Spacing(_, predicate, _)  => Some(predicate)
      case Rule.Every(_, predicate, _)    => Some(predicate)
    }

  private def describe(predicate: ItemPredicate, positive: Boolean): String =
    predicate match {
      case ItemPredicate.KindCase(kind) =>
        if (positive)
          s"is ${noun(kind)}"
        else
          s"is not ${noun(kind)}"
      case ItemPredicate.SpeakerCountryCase(country) =>
        if (positive)
          s"has a speaker from $country"
        else
          s"has no speaker from $country"
      case ItemPredicate.HasTagCase(tag) =>
        if (positive)
          s"is tagged \"$tag\""
        else
          s"is not tagged \"$tag\""
      case ItemPredicate.ConferenceCase(conference) =>
        if (positive)
          s"is from $conference"
        else
          s"is not from $conference"
      case ItemPredicate.MaxDurationSecondsCase(max) =>
        if (positive)
          s"is at most ${max / 60} min"
        else
          s"is longer than ${max / 60} min"
    }

  private def noun(kind: ItemKind): String =
    kind match {
      case ItemKind.AD   => "an ad"
      case ItemKind.TALK => "a talk"
    }

  private def satisfies(predicate: ItemPredicate, item: PlaylistItem): Boolean =
    (predicate, item) match {
      case (ItemPredicate.KindCase(kind), _)  => kindOf(item) == kind
      case (ItemPredicate.HasTagCase(tag), _) => item.tags.contains(tag)
      case (ItemPredicate.SpeakerCountryCase(country), talk: PlaylistItem.Talk) =>
        talk.speakers.exists(_.country.contains(country))
      case (ItemPredicate.ConferenceCase(conference), talk: PlaylistItem.Talk) =>
        talk.conference == conference
      case (ItemPredicate.MaxDurationSecondsCase(max), talk: PlaylistItem.Talk) =>
        talk.durationSeconds <= max
      // Ads take no time, so they fit any duration limit.
      case (ItemPredicate.MaxDurationSecondsCase(_), _: PlaylistItem.Ad) => true
      case (_, _: PlaylistItem.Ad)                                       => false
    }

  private def kindOf(item: PlaylistItem): ItemKind =
    item match {
      case _: PlaylistItem.Talk => ItemKind.TALK
      case _: PlaylistItem.Ad   => ItemKind.AD
    }

}
