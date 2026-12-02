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
import talks.api.ItemAttribute
import talks.api.ItemKind
import talks.api.ItemPredicate
import talks.api.ItemRef
import talks.api.PlaylistItem
import talks.api.Rule
import talks.api.RuleEvaluation
import talks.api.RuleOutcome

trait RuleEngine {

  // The trace only names items (ItemRef); the items still matching come alongside, for picking from.
  def evaluate(
    kind: ItemKind,
    rules: List[Rule],
    candidates: List[PlaylistItem],
    history: List[PlaylistItem],
    experiments: Set[Experiment],
  ): IO[(Evaluation, List[PlaylistItem])]

  def satisfiesPredicate(rule: Rule, item: PlaylistItem): Option[Boolean]
}

object RuleEngine {

  val instance: RuleEngine =
    new RuleEngine {

      def evaluate(
        kind: ItemKind,
        rules: List[Rule],
        candidates: List[PlaylistItem],
        history: List[PlaylistItem],
        experiments: Set[Experiment],
      ): IO[(Evaluation, List[PlaylistItem])] = {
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
                rejected = rejected.map(refOf),
                attributes = attributesOf(rule),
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
            IO.pure(
              (
                Evaluation(
                  kind = kind,
                  matching = remaining.map(refOf),
                  rules = evaluations.reverse,
                ),
                remaining,
              ).asRight
            )

          case (rule :: rest, remaining, evaluations) =>
            evaluateRule(rule, remaining).map {
              case (Nil, evaluation) if rest.nonEmpty =>
                val stopped = evaluation.copy(logs =
                  evaluation.logs :+ s"No candidates left, so the remaining ${rest.size} rule(s) are not evaluated"
                )
                (
                  Evaluation(kind = kind, matching = Nil, rules = (stopped :: evaluations).reverse),
                  Nil,
                ).asRight

              case (next, evaluation) if settles(rule, evaluation) && rest.nonEmpty =>
                val settled = evaluation.copy(logs =
                  evaluation.logs :+ s"This rule settles the position, so the remaining ${rest.size} rule(s) are not evaluated"
                )
                (
                  Evaluation(
                    kind = kind,
                    matching = next.map(refOf),
                    rules = (settled :: evaluations).reverse,
                  ),
                  next,
                ).asRight

              case (next, evaluation) => (rest, next, evaluation :: evaluations).asLeft
            }
        }
      }

      def satisfiesPredicate(rule: Rule, item: PlaylistItem): Option[Boolean] = predicateOf(rule)
        .map(
          satisfies(_, item)
        )

    }

  private def refOf(item: PlaylistItem): ItemRef = ItemRef(
    id = item.id,
    title =
      item match {
        case talk: PlaylistItem.Talk => talk.title
        case ad: PlaylistItem.Ad     => ad.name
      },
  )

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

      case Rule.Follow(after, predicate, _) =>
        history.lastOption match {
          case Some(previous) if satisfies(after, previous) =>
            context("previousPosition" -> number(history.size)) *>
              log(s"The previous item ${describe(after, true)}") *>
              expect(predicate, true)
          case _ => log(s"The previous item doesn't match, so this rule doesn't apply").as(None)
        }

      case Rule.OnlyAfter(after, predicate, _) =>
        history.indexWhere(satisfies(after, _)) match {
          case -1 =>
            log(s"No item that ${describe(after, true)} has played yet") *> expect(predicate, false)
          case index =>
            context("unlockedAtPosition" -> number(index + 1)) *>
              log(
                s"An item that ${describe(after, true)} played at position ${index + 1}, so this rule no longer applies"
              )
                .as(None)
        }

      case Rule.Spacing(n, predicate, _, offset) =>
        (history.lastIndexWhere(satisfies(predicate, _)), offset) match {
          case (-1, None) =>
            log(
              s"No earlier item ${describe(predicate, true)}, so spacing starts once one is played"
            )
              .as(None)

          case (-1, Some(first)) =>
            val due = position >= first

            context("firstDuePosition" -> number(first)) *>
              log(
                if (due)
                  s"No earlier item ${describe(predicate, true)}, and the first one is due at position $first"
                else
                  s"Too soon: the first item that ${describe(predicate, true)} is due at position $first"
              ) *>
              expect(predicate, due)

          case (lastIndex, _) =>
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

  // What a rule reads from each candidate. Follow and onlyAfter also look at the earlier items, but only their `item`
  // is checked against the candidates. No repeats compares ids.
  private def attributesOf(rule: Rule): List[ItemAttribute] =
    predicateOf(rule)
      .fold(List(ItemAttribute.ID))(predicate => List(attributeOf(predicate)))

  private def attributeOf(predicate: ItemPredicate): ItemAttribute =
    predicate match {
      case ItemPredicate.KindCase(_)               => ItemAttribute.KIND
      case ItemPredicate.HasTagCase(_)             => ItemAttribute.TAGS
      case ItemPredicate.SpeakerCountryCase(_)     => ItemAttribute.SPEAKER
      case ItemPredicate.SpeakerCase(_)            => ItemAttribute.SPEAKER
      case ItemPredicate.ConferenceCase(_)         => ItemAttribute.CONFERENCE
      case ItemPredicate.MaxDurationSecondsCase(_) => ItemAttribute.DURATION
      case ItemPredicate.AuthorCase(_)             => ItemAttribute.AUTHOR
    }

  private def predicateOf(rule: Rule): Option[ItemPredicate] =
    rule match {
      case Rule.NoRepeats(_)                => None
      case Rule.Requirement(predicate, _)   => Some(predicate)
      case Rule.Spacing(_, predicate, _, _) => Some(predicate)
      case Rule.Follow(_, predicate, _)     => Some(predicate)
      case Rule.OnlyAfter(_, predicate, _)  => Some(predicate)
    }

  // A follow rule that applied (and left something) decides the position on its own.
  private def settles(rule: Rule, evaluation: RuleEvaluation): Boolean =
    rule match {
      case _: Rule.Follow =>
        evaluation.outcome == RuleOutcome.APPLIED && evaluation.matchedAfter > 0
      case _ => false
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
      case ItemPredicate.SpeakerCase(name) =>
        if (positive)
          s"has $name as a speaker"
        else
          s"doesn't have $name as a speaker"
      case ItemPredicate.AuthorCase(author) =>
        if (positive)
          s"is by $author"
        else
          s"is not by $author"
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
      case (ItemPredicate.SpeakerCase(name), talk: PlaylistItem.Talk) =>
        talk.speakers.exists(_.name == name)
      case (ItemPredicate.AuthorCase(author), ad: PlaylistItem.Ad) => ad.author == author
      case (ItemPredicate.AuthorCase(_), _: PlaylistItem.Talk)     => false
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
