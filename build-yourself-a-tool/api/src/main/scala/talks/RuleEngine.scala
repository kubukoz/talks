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
          IO(applyRule(kind, rule, remaining, history, position).run).timed.map {
            case (elapsed, (diagnostics, split)) =>
              val (matched, rejected) = split.getOrElse((remaining, Nil))
              val skippable = skippableOf(rule) && !neverSkippable
              val skipOverridden = skippableOf(rule) && neverSkippable && split.exists(_._1.isEmpty)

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

              case (next, evaluation) if rule.isInstanceOf[Rule.Halt] && rest.nonEmpty =>
                val halted = evaluation.copy(logs =
                  evaluation.logs :+ s"Halted, so the remaining ${rest.size} rule(s) are not evaluated"
                )
                (
                  Evaluation(
                    kind = kind,
                    matching = next.map(refOf),
                    rules = (halted :: evaluations).reverse,
                  ),
                  next,
                ).asRight

              case (next, evaluation) => (branchOf(rule, history) ++ rest, next, evaluation :: evaluations).asLeft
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

  private def skippableOf(rule: Rule): Boolean =
    rule match {
      case r: Rule.NoRepeats                                      => r.skippable
      case r: Rule.DifferentSpeakers                              => r.skippable
      case r: Rule.Requirement                                    => r.skippable
      case r: Rule.Spacing                                        => r.skippable
      case r: Rule.OnlyAfter                                      => r.skippable
      case r: Rule.AtLeastOneIn                                   => r.skippable
      case _: Rule.Conditional | _: Rule.Halt | _: Rule.AllowAll => false
    }

  private def previousMatches(predicate: ItemPredicate, history: List[PlaylistItem]): Boolean =
    history.lastOption.exists(satisfies(predicate, _))

  // The rules a conditional continues with. They are evaluated next, before the ones after it.
  private def branchOf(rule: Rule, history: List[PlaylistItem]): List[Rule] =
    rule match {
      case Rule.Conditional(predicate, matched, otherwise) =>
        if (previousMatches(predicate, history))
          matched
        else
          otherwise
      case _ => Nil
    }

  private def applyRule(
    kind: ItemKind,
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

      case Rule.DifferentSpeakers(_) =>
        history.lastIndexWhere(kindOf(_) == ItemKind.TALK) match {
          case -1 => log("No talk has played yet, so this rule doesn't apply").as(None)
          case index =>
            val previous = history(index) match {
              case talk: PlaylistItem.Talk => talk.speakers.map(_.name).toSet
              case _: PlaylistItem.Ad      => Set.empty[String]
            }
            val (kept, rejected) = candidates.partition {
              case talk: PlaylistItem.Talk => !talk.speakers.exists(speaker => previous(speaker.name))
              case _: PlaylistItem.Ad      => true
            }

            context("lastMatchPosition" -> number(index + 1)) *>
              log(
                s"The previous talk, at position ${index + 1}, was by ${previous.toList.sorted.mkString(", ")}, so position $position needs a talk without them"
              )
                .as((kept, rejected).some)
        }

      case Rule.Requirement(predicate, _) => expect(predicate, true)

      case Rule.Conditional(predicate, _, _) =>
        val message =
          if (previousMatches(predicate, history))
            s"The previous item ${describe(predicate, true)}, so the \"then\" rules follow"
          else if (history.isEmpty)
            "Nothing has played yet, so the \"otherwise\" rules follow"
          else
            s"The previous item ${describe(predicate, false)}, so the \"otherwise\" rules follow"

        log(message).as((candidates, Nil).some)

      case _: Rule.Halt | _: Rule.AllowAll =>
        (candidates, List.empty[PlaylistItem]).some.pure[Logged]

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

      case Rule.AtLeastOneIn(n, predicate, _) =>
        val sameKind = history.filter(kindOf(_) == kind)
        val window = sameKind.takeRight(n - 1)
        val start = sameKind.size - window.size + 1

        window.lastIndexWhere(satisfies(predicate, _)) match {
          case -1 if window.size == n - 1 =>
            context("windowSize" -> number(window.size)) *>
              log(
                s"None of the last ${window.size} ${kind.stringValue}s ${describe(predicate, true)}, so this one must"
              ) *>
              expect(predicate, true)
          case -1 =>
            context("windowSize" -> number(window.size)) *>
              log(
                s"No ${kind.stringValue} so far ${describe(predicate, true)}, but only ${window.size} of the $n have played"
              )
                .as(None)
          case index =>
            context("lastMatchOfKind" -> number(start + index)) *>
              log(
                s"The ${ordinal(start + index)} ${kind.stringValue} ${describe(predicate, true)}, within the last ${n - 1}"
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

  // What a rule reads from each candidate. OnlyAfter also looks at the earlier items, but only its `item`
  // is checked against the candidates. No repeats compares ids; different speakers compares speakers with the previous talk.
  private def attributesOf(rule: Rule): List[ItemAttribute] =
    rule match {
      case _: Rule.DifferentSpeakers                             => List(ItemAttribute.SPEAKER)
      case _: Rule.Conditional | _: Rule.Halt | _: Rule.AllowAll => Nil
      case _                         =>
        predicateOf(rule).fold(List(ItemAttribute.ID))(predicate => List(attributeOf(predicate)))
    }

  private def attributeOf(predicate: ItemPredicate): ItemAttribute =
    predicate match {
      case ItemPredicate.KindCase(_)               => ItemAttribute.KIND
      case ItemPredicate.HasTagCase(_)             => ItemAttribute.TAGS
      case ItemPredicate.SpeakerCountryCase(_)     => ItemAttribute.SPEAKER
      case ItemPredicate.SpeakerGenderCase(_)      => ItemAttribute.SPEAKER
      case ItemPredicate.SpeakerCase(_)            => ItemAttribute.SPEAKER
      case ItemPredicate.ConferenceCase(_)         => ItemAttribute.CONFERENCE
      case ItemPredicate.MaxDurationSecondsCase(_) => ItemAttribute.DURATION
      case ItemPredicate.AuthorCase(_)             => ItemAttribute.AUTHOR
    }

  private def predicateOf(rule: Rule): Option[ItemPredicate] =
    rule match {
      case Rule.NoRepeats(_)                => None
      case Rule.DifferentSpeakers(_)        => None
      case Rule.Requirement(predicate, _)   => Some(predicate)
      case Rule.Spacing(_, predicate, _, _) => Some(predicate)
      case _: Rule.Conditional              => None
      case _: Rule.Halt                     => None
      case _: Rule.AllowAll                 => None
      case Rule.OnlyAfter(_, predicate, _)  => Some(predicate)
      case Rule.AtLeastOneIn(_, predicate, _) => Some(predicate)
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
      case ItemPredicate.SpeakerGenderCase(gender) =>
        if (positive)
          s"has a ${gender.stringValue} speaker"
        else
          s"has no ${gender.stringValue} speaker"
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
      case (ItemPredicate.SpeakerGenderCase(gender), talk: PlaylistItem.Talk) =>
        talk.speakers.exists(_.gender.contains(gender))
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

  private def ordinal(n: Int): String =
    n % 100 match {
      case 11 | 12 | 13 => s"${n}th"
      case _            =>
        n % 10 match {
          case 1 => s"${n}st"
          case 2 => s"${n}nd"
          case 3 => s"${n}rd"
          case _ => s"${n}th"
        }
    }

  private def kindOf(item: PlaylistItem): ItemKind =
    item match {
      case _: PlaylistItem.Talk => ItemKind.TALK
      case _: PlaylistItem.Ad   => ItemKind.AD
    }

}
