<?php
/**
 * Tests for PostUpdater: posts change all together or not at all
 * (file management criteria 6 and 7).
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Files\PostUpdater;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Applies post changes, verifies each one, and puts everything back on failure.
 */
#[CoversClass( PostUpdater::class )]
final class PostUpdaterTest extends TestCase {

	/**
	 * Post contents by id, as the stand-in database holds them.
	 *
	 * @var array<int, string>
	 */
	private array $stored = array(
		1 => 'one',
		2 => 'two',
		3 => 'three',
	);

	/**
	 * An updater over the stand-in database.
	 *
	 * @param \Closure(int, string): string|null $filter Changes what a save stores (to mimic WordPress filters), or null.
	 * @return PostUpdater
	 */
	private function updater( ?\Closure $filter = null ): PostUpdater {
		return new PostUpdater(
			function ( int $id, string $content ) use ( $filter ): bool {
				if ( ! array_key_exists( $id, $this->stored ) ) {
					return false;
				}

				$this->stored[ $id ] = null === $filter ? $content : $filter( $id, $content );
				return true;
			},
			fn ( int $id ): ?string => $this->stored[ $id ] ?? null
		);
	}

	/**
	 * Every change is applied.
	 */
	#[Test]
	public function changes_are_applied(): void {
		$failed = $this->updater()->apply(
			array(
				array(
					'id'     => 1,
					'before' => 'one',
					'after'  => 'ONE',
				),
				array(
					'id'     => 2,
					'before' => 'two',
					'after'  => 'TWO',
				),
			)
		);

		self::assertNull( $failed );
		self::assertSame(
			array(
				1 => 'ONE',
				2 => 'TWO',
				3 => 'three',
			),
			$this->stored
		);
	}

	/**
	 * A post changed since it was read, a post that can't be saved, and a
	 * save that stores something else each undo every change (criterion 7).
	 */
	#[Test]
	public function any_failure_puts_every_post_back(): void {
		$changes = array(
			array(
				'id'     => 1,
				'before' => 'one',
				'after'  => 'ONE',
			),
			array(
				'id'     => 2,
				'before' => 'two',
				'after'  => 'TWO',
			),
		);

		// Post 2 was edited by someone else meanwhile.
		$this->stored[2] = 'two, edited';
		self::assertSame( 2, $this->updater()->apply( $changes ) );
		self::assertSame(
			array(
				1 => 'one',
				2 => 'two, edited',
				3 => 'three',
			),
			$this->stored
		);

		// Post 9 does not exist.
		$this->stored[2] = 'two';
		self::assertSame(
			9,
			$this->updater()->apply(
				array_merge(
					$changes,
					array(
						array(
							'id'     => 9,
							'before' => 'x',
							'after'  => 'y',
						),
					)
				)
			)
		);
		self::assertSame(
			array(
				1 => 'one',
				2 => 'two',
				3 => 'three',
			),
			$this->stored
		);

		// A filter changed what was stored for post 2.
		$filter = static fn ( int $id, string $content ): string => 2 === $id && 'TWO' === $content ? 'TWO (filtered)' : $content;
		self::assertSame( 2, $this->updater( $filter )->apply( $changes ) );
		self::assertSame(
			array(
				1 => 'one',
				2 => 'two',
				3 => 'three',
			),
			$this->stored
		);
	}

	/**
	 * The site updater saves through wp_update_post with slashed data, and
	 * reads through get_post.
	 */
	#[Test]
	public function the_site_updater_uses_wordpress(): void {
		$post               = new \WP_Post( (object) array( 'ID' => 4 ) );
		$post->post_content = 'before \\ "q"';

		Functions\when( 'wp_slash' )->alias( static fn ( array $data ): array => array_map( static fn ( mixed $v ): mixed => is_string( $v ) ? addslashes( $v ) : $v, $data ) );
		Functions\expect( 'wp_update_post' )
			->once()
			->with(
				array(
					'ID'           => 4,
					'post_content' => 'after \\\\ \\"q\\"',
				),
				true
			)
			->andReturnUsing(
				static function () use ( $post ): int {
					$post->post_content = 'after \\ "q"';
					return 4;
				}
			);
		Functions\when( 'get_post' )->alias( static fn ( int $id ): ?\WP_Post => 4 === $id ? $post : null );
		Functions\when( 'is_wp_error' )->alias( static fn ( mixed $value ): bool => $value instanceof \WP_Error );

		self::assertNull(
			PostUpdater::for_site()->apply(
				array(
					array(
						'id'     => 4,
						'before' => 'before \\ "q"',
						'after'  => 'after \\ "q"',
					),
				)
			)
		);
		self::assertSame(
			5,
			PostUpdater::for_site()->apply(
				array(
					array(
						'id'     => 5,
						'before' => 'x',
						'after'  => 'y',
					),
				)
			)
		);
	}
}
