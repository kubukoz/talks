package talks

import cats.effect.IO
import cats.effect.std.Random

trait Randomizer {
  def elementOf[A](values: Iterable[A]): IO[A]
}

object Randomizer {

  def seeded(seed: Long): IO[Randomizer] = Random.scalaUtilRandomSeedLong[IO](seed).map(fromRandom)

  private def fromRandom(random: Random[IO]): Randomizer =
    new Randomizer {
      def elementOf[A](values: Iterable[A]): IO[A] = random.elementOf(values)
    }

}
