package talks

import cats.effect.IO
import talks.api.RuleSet

trait RuleRepository {
  def getAll: IO[RuleSet]
}

object RuleRepository {

  def const(rules: RuleSet): RuleRepository =
    new RuleRepository {
      val getAll: IO[RuleSet] = IO.pure(rules)
    }

}
