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
			fn ( int $id ): ?string => $this->stored[ $id ] ?? null,
			static fn ( int $id ): ?string => 3 === $id ? PostUpdater::OPEN : null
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
		self::assertSame(
			array(
				'failed'     => 2,
				'unrestored' => array(),
			),
			$this->updater()->apply( $changes )
		);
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
			array(
				'failed'     => 9,
				'unrestored' => array(),
			),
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
		self::assertSame(
			array(
				'failed'     => 2,
				'unrestored' => array(),
			),
			$this->updater( $filter )->apply( $changes )
		);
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
			array(
				'failed'     => 5,
				'unrestored' => array(),
			),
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
	/**
	 * An undo that doesn't hold is reported, so the post can be named (SR-03).
	 */
	#[Test]
	public function a_failed_undo_is_reported(): void {
		// Post 1 can be changed, but its undo is filtered; post 2 fails.
		$filter = static fn ( int $id, string $content ): string => 1 === $id && 'one' === $content ? 'one (filtered)' : $content;

		self::assertSame(
			array(
				'failed'     => 2,
				'unrestored' => array( 1 ),
			),
			$this->updater( $filter )->apply(
				array(
					array(
						'id'     => 1,
						'before' => 'one',
						'after'  => 'ONE',
					),
					array(
						'id'     => 2,
						'before' => 'changed meanwhile',
						'after'  => 'TWO',
					),
				)
			)
		);
	}

	/**
	 * Obstacles are found for each post before anything changes.
	 */
	#[Test]
	public function obstacles_are_found_per_post(): void {
		self::assertSame(
			array( 3 => PostUpdater::OPEN ),
			$this->updater()->obstacles(
				array(
					array(
						'id'     => 1,
						'before' => 'one',
						'after'  => 'ONE',
					),
					array(
						'id'     => 3,
						'before' => 'three',
						'after'  => 'THREE',
					),
				)
			)
		);
		self::assertSame( 'three', $this->stored[3] ?? null );
	}

	/**
	 * The site's obstacles: another user's edit lock, an overdue schedule,
	 * and WordPress's save filters changing content, title or excerpt,
	 * for the new content or the undo (SR-02, SR-05, SR-17).
	 */
	#[Test]
	public function the_site_finds_obstacles_with_wordpress(): void {
		$post               = new \WP_Post( (object) array( 'ID' => 4 ) );
		$post->post_status  = 'publish';
		$post->post_title   = 'Day <b>1</b>';
		$post->post_excerpt = '';
		/**
		 * The edit lock wp_check_post_lock() reports: a user id, or false.
		 *
		 * @var int|false $lock
		 */
		$lock   = false;
		$filter = static fn ( string $value ): string => $value;

		Functions\when( 'get_post' )->alias( static fn ( int $id ): ?\WP_Post => 4 === $id ? $post : null );
		Functions\when( 'wp_check_post_lock' )->alias(
			static function () use ( &$lock ): int|false {
				return $lock;
			}
		);
		Functions\when( 'get_post_time' )->justReturn( time() - 60 );
		Functions\when( 'wp_slash' )->alias( static fn ( array $data ): array => array_map( static fn ( mixed $v ): mixed => is_string( $v ) ? addslashes( $v ) : $v, $data ) );
		Functions\when( 'wp_unslash' )->alias( static fn ( mixed $data ): mixed => is_array( $data ) ? array_map( static fn ( mixed $v ): mixed => is_string( $v ) ? stripslashes( $v ) : $v, $data ) : $data );
		Functions\when( 'sanitize_post' )->alias(
			static function ( array $data ) use ( &$filter ): array {
				foreach ( array( 'post_content', 'post_title', 'post_excerpt' ) as $field ) {
					$value          = $data[ $field ] ?? '';
					$data[ $field ] = addslashes( $filter( stripslashes( is_string( $value ) ? $value : '' ) ) );
				}

				return $data;
			}
		);

		$updater = PostUpdater::for_site();
		$change  = array(
			array(
				'id'     => 4,
				'before' => 'old <iframe></iframe>',
				'after'  => 'new <iframe></iframe>',
			),
			array(
				'id'     => 5,
				'before' => 'gone',
				'after'  => 'gone too',
			),
		);

		self::assertSame( array(), $updater->obstacles( $change ) );

		$lock = 7;
		self::assertSame( array( 4 => PostUpdater::OPEN ), $updater->obstacles( $change ) );

		$lock              = false;
		$post->post_status = 'future';
		self::assertSame( array( 4 => PostUpdater::OVERDUE ), $updater->obstacles( $change ) );

		$post->post_status = 'draft';
		$filter            = static fn ( string $value ): string => str_replace( '<iframe></iframe>', '', $value );
		self::assertSame( array( 4 => PostUpdater::FILTERED ), $updater->obstacles( $change ) );

		$filter              = static fn ( string $value ): string => strip_tags( $value );
		$change[0]['before'] = 'old';
		$change[0]['after']  = 'new';
		self::assertSame( array( 4 => PostUpdater::FILTERED ), $updater->obstacles( $change ), 'The title would lose its markup.' );
	}
}
