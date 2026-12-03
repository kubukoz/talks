package talks

import cats.effect.IO
import cats.effect.std.SecureRandom

trait SeedGenerator {
  def next: IO[Long]
}

object SeedGenerator {

  val secure: IO[SeedGenerator] = SecureRandom.javaSecuritySecureRandom[IO].map { random =>
    new SeedGenerator {
      val next: IO[Long] = random.nextLong
    }
  }

}
