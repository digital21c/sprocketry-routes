<?php
/**
 * Tests for the record of an unfinished rename or move (security review SR-04).
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Files\UnfinishedAction;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Checks when a record counts as unfinished, and that stored records are
 * checked again when read.
 */
#[CoversClass( UnfinishedAction::class )]
final class UnfinishedActionTest extends TestCase {

	/**
	 * The stored option, or null.
	 *
	 * @var mixed
	 */
	private mixed $stored = null;

	/**
	 * Stubs the Options API over $stored.
	 */
	protected function setUp(): void {
		parent::setUp();

		Functions\when( 'get_option' )->alias(
			function ( string $name, mixed $fallback = false ): mixed {
				if ( UnfinishedAction::OPTION !== $name || null === $this->stored ) {
					return $fallback;
				}

				return $this->stored;
			}
		);
		Functions\when( 'update_option' )->alias(
			function ( string $name, mixed $value, bool $autoload ): bool {
				self::assertSame( UnfinishedAction::OPTION, $name );
				self::assertFalse( $autoload );
				$this->stored = $value;
				return true;
			}
		);
		Functions\when( 'delete_option' )->alias(
			function (): bool {
				$this->stored = null;
				return true;
			}
		);
	}

	/**
	 * A record is reported only after the grace period and until it expires,
	 * and an expired one is removed.
	 */
	#[Test]
	public function a_record_is_reported_between_grace_and_expiry(): void {
		$journal = new UnfinishedAction();
		$posts   = array(
			array(
				'id'    => 7,
				'title' => 'Day 1',
			),
		);
		$journal->start( '"a.gpx" in Taiwan', '"b.gpx" in Taiwan', $posts, 1000 );

		self::assertNull( $journal->pending( 1000 + UnfinishedAction::GRACE - 1 ), 'Still running.' );
		self::assertSame(
			array(
				'from'    => '"a.gpx" in Taiwan',
				'to'      => '"b.gpx" in Taiwan',
				'posts'   => $posts,
				'started' => 1000,
			),
			$journal->pending( 1000 + UnfinishedAction::GRACE )
		);
		self::assertNotNull( $journal->pending( 1000 + UnfinishedAction::LIFETIME ) );
		self::assertNull( $journal->pending( 1001 + UnfinishedAction::LIFETIME ) );
		self::assertNull( $this->stored, 'An expired record is removed.' );

		$journal->start( 'x', 'y', array(), 5 );
		$journal->finish();
		self::assertNull( $journal->pending( 10000 ) );
	}

	/**
	 * A malformed record is ignored and removed.
	 *
	 * @param mixed $stored Stored value.
	 */
	#[Test]
	#[DataProvider( 'malformed' )]
	public function a_malformed_record_is_ignored_and_removed( mixed $stored ): void {
		$this->stored = $stored;

		self::assertNull( ( new UnfinishedAction() )->pending( 100000 ) );
		self::assertNull( $this->stored );
	}

	/**
	 * Malformed records.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function malformed(): array {
		$good = array(
			'from'    => 'a',
			'to'      => 'b',
			'posts'   => array(),
			'started' => 1,
		);

		return array(
			'not an array'      => array( 'text' ),
			'missing from'      => array( array_diff_key( $good, array( 'from' => 0 ) ) ),
			'number as to'      => array( array( 'to' => 5 ) + $good ),
			'text as started'   => array( array( 'started' => '1' ) + $good ),
			'posts not a list'  => array( array( 'posts' => 'x' ) + $good ),
			'post not an array' => array( array( 'posts' => array( 'x' ) ) + $good ),
			'post without id'   => array( array( 'posts' => array( array( 'title' => 'x' ) ) ) + $good ),
			'html is just text' => array(
				array(
					'posts' => array(
						array(
							'id'    => '1',
							'title' => '<b>',
						),
					),
				) + $good,
			),
		);
	}
}
