<?php
/**
 * Tests for the file action lock (security review SR-21).
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Files\ActionLock;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Checks taking, refusing, taking over and giving back the lock.
 */
#[CoversClass( ActionLock::class )]
final class ActionLockTest extends TestCase {

	/**
	 * The stored lock, or null.
	 *
	 * @var mixed
	 */
	private mixed $stored = null;

	/**
	 * Stubs the Options API over $stored.
	 */
	protected function setUp(): void {
		parent::setUp();

		Functions\when( 'add_option' )->alias(
			function ( string $name, mixed $value, string $deprecated, bool $autoload ): bool {
				self::assertSame( ActionLock::OPTION, $name );
				self::assertFalse( $autoload );

				if ( null !== $this->stored ) {
					return false;
				}

				$this->stored = $value;
				return true;
			}
		);
		Functions\when( 'get_option' )->alias( fn (): mixed => $this->stored ?? false );
		Functions\when( 'delete_option' )->alias(
			function (): bool {
				$this->stored = null;
				return true;
			}
		);
	}

	/**
	 * A free lock is taken; a fresh one is refused; one left behind for a
	 * minute or more, or a damaged one, is taken over; release frees it.
	 */
	#[Test]
	public function the_lock_is_taken_refused_taken_over_and_released(): void {
		$lock = new ActionLock();

		self::assertTrue( $lock->acquire( 1000 ) );
		self::assertSame( 1000, $this->stored );
		self::assertFalse( $lock->acquire( 1000 + ActionLock::EXPIRES - 1 ) );
		self::assertTrue( $lock->acquire( 1000 + ActionLock::EXPIRES ) );
		self::assertSame( 1000 + ActionLock::EXPIRES, $this->stored );

		$this->stored = 'damaged';
		self::assertTrue( $lock->acquire( 5000 ) );

		$lock->release();
		self::assertNull( $this->stored );
	}
}
