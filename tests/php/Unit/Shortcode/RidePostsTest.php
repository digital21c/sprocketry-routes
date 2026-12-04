<?php
/**
 * Tests for finding each Trip overview ride's post.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Shortcode;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\RidePosts;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Upload\NameRules;

/**
 * Verifies which post each ride links to (trip overview design note, Q1, Q1a, criterion 9).
 */
#[CoversClass( RidePosts::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Library::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( NameRules::class )]
final class RidePostsTest extends TestCase {

	/**
	 * How many times the finder searched the posts.
	 *
	 * @var int
	 */
	private int $searches = 0;

	/**
	 * How many times the finder opened the library.
	 *
	 * @var int
	 */
	private int $lookups = 0;

	/**
	 * Temporary library folder.
	 *
	 * @var string
	 */
	private string $base = '';

	/**
	 * Creates a library with two rides and stubs WordPress lookups.
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->base = sys_get_temp_dir() . '/spr-routes-rp-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base . '/trip', 0777, true );
		file_put_contents( $this->base . '/trip/one.gpx', '<gpx/>' );
		file_put_contents( $this->base . '/trip/two.gpx', '<gpx/>' );

		Functions\when( 'get_term_by' )->alias(
			static fn ( string $field, string $value ): \WP_Term|false => 'trip' === strtolower( $value )
				? new \WP_Term( (object) array( 'slug' => 'trip' ) )
				: false
		);
		self::stub_shortcode_parser();
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		unlink( $this->base . '/trip/one.gpx' );
		unlink( $this->base . '/trip/two.gpx' );
		rmdir( $this->base . '/trip' );
		rmdir( $this->base );
		parent::tearDown();
	}

	/**
	 * The finder over the given posts.
	 *
	 * @param list<array{id: int, title: string, url: string, content: string}> $posts Published posts, oldest first.
	 * @return RidePosts
	 */
	private function finder( array $posts ): RidePosts {
		return new RidePosts( static fn (): array => $posts, fn (): Library => new Library( $this->base, 'https://example.test/gpx' ) );
	}

	/**
	 * A post in the shape the finder reads.
	 *
	 * @param int    $id      Post id.
	 * @param string $content Post content.
	 * @return array{id: int, title: string, url: string, content: string}
	 */
	private static function post( int $id, string $content ): array {
		return array(
			'id'      => $id,
			'title'   => 'Post ' . $id,
			'url'     => 'https://example.test/?p=' . $id,
			'content' => $content,
		);
	}

	/**
	 * The two rides.
	 *
	 * @return list<GpxFile>
	 */
	private function rides(): array {
		$library = new Library( $this->base, 'https://example.test/gpx' );
		$files   = $library->files( 'trip' );

		self::assertIsArray( $files );

		return $files;
	}

	/**
	 * Each ride links to the oldest post that shows it as a single map;
	 * overviews, other files and unknown categories don't count.
	 */
	#[Test]
	public function each_ride_links_to_the_oldest_post_that_shows_it(): void {
		$links = $this->finder(
			array(
				self::post( 1, '[gpx-view category="trip"] [gpx-view category="Nowhere" gpx-file="one.gpx"] [gpx-view category="trip" gpx-file="missing.gpx"]' ),
				self::post( 2, 'Day one: [gpx-view category="Trip" gpx-file="one.gpx" color="#f00"]' ),
				self::post( 3, 'A summary reusing it: [gpx-view category="trip" gpx-file="one.gpx"]' ),
				self::post( 4, '[gpx-view category="trip" gpx-file="two.gpx"]' ),
			)
		)->for_files( $this->rides(), 0 );

		self::assertSame(
			array(
				'https://example.test/gpx/trip/one.gpx' => array(
					'url'   => 'https://example.test/?p=2',
					'title' => 'Post 2',
				),
				'https://example.test/gpx/trip/two.gpx' => array(
					'url'   => 'https://example.test/?p=4',
					'title' => 'Post 4',
				),
			),
			$links
		);
	}

	/**
	 * The overview's own post is skipped, and only the rides asked for are linked.
	 */
	#[Test]
	public function the_overviews_post_and_other_rides_are_left_out(): void {
		$posts  = array(
			self::post( 9, '[gpx-view category="trip" gpx-file="one.gpx"] [gpx-view category="trip" gpx-file="two.gpx"]' ),
		);
		$rides  = $this->rides();
		$finder = $this->finder( $posts );

		self::assertSame( array(), $finder->for_files( $rides, 9 ) );
		self::assertSame( array( 'https://example.test/gpx/trip/two.gpx' ), array_keys( $finder->for_files( array_slice( $rides, 1 ), 0 ) ) );
		self::assertSame( array(), $finder->for_files( array(), 0 ), 'No rides, no lookup.' );
	}

	/**
	 * One finder searches the posts once, however many overviews it serves,
	 * and looks each file up once (SR-12).
	 */
	#[Test]
	public function posts_are_searched_once_per_request(): void {
		$posts  = array(
			self::post( 1, '[gpx-view category="trip" gpx-file="one.gpx"] [gpx-view category="trip" gpx-file="one.gpx"]' ),
			self::post( 2, '[gpx-view category="trip" gpx-file="one.gpx"] [gpx-view category="trip" gpx-file="gone.gpx"]' ),
		);
		$finder = new RidePosts(
			function () use ( $posts ): array {
				++$this->searches;
				return $posts;
			},
			function (): Library {
				++$this->lookups;
				return new Library( $this->base, 'https://example.test/gpx' );
			}
		);
		$rides  = $this->rides();

		self::assertSame( array(), $finder->for_files( array(), 0 ), 'No files: no search.' );
		self::assertSame( 0, $this->searches );

		$first  = $finder->for_files( $rides, 0 );
		$second = $finder->for_files( $rides, 1 );

		self::assertSame( 1, $this->searches );
		self::assertSame( 1, $this->lookups );
		self::assertSame( 'https://example.test/?p=1', self::array_at( $first, (string) ( $rides[0] ?? null )?->url )['url'] ?? null );
		self::assertSame( 'https://example.test/?p=2', self::array_at( $second, (string) ( $rides[0] ?? null )?->url )['url'] ?? null );
	}

	/**
	 * Only published posts any visitor can read are loaded, oldest first.
	 */
	#[Test]
	public function only_public_posts_are_loaded(): void {
		$open     = new \WP_Post( (object) array( 'ID' => 1 ) );
		$hidden   = new \WP_Post( (object) array( 'ID' => 2 ) );
		$captured = array();

		$open->post_content = '[gpx-view]';
		Functions\when( 'get_posts' )->alias(
			static function ( array $query ) use ( &$captured, $open, $hidden ): array {
				$captured = $query;

				return array( $open, $hidden );
			}
		);
		Functions\when( 'is_post_publicly_viewable' )->alias( static fn ( \WP_Post $post ): bool => 1 === $post->ID );
		Functions\when( 'get_permalink' )->justReturn( 'https://example.test/open/' );
		Functions\when( 'get_the_title' )->justReturn( 'Open' );

		self::assertSame(
			array(
				array(
					'id'      => 1,
					'title'   => 'Open',
					'url'     => 'https://example.test/open/',
					'content' => '[gpx-view]',
				),
			),
			RidePosts::public_posts()
		);
		self::assertSame( 'publish', $captured['post_status'] ?? null );
		self::assertFalse( $captured['has_password'] ?? null );
		// SR-12: no paging count, and no post meta or terms, which are never used.
		self::assertTrue( $captured['no_found_rows'] ?? null );
		self::assertFalse( $captured['update_post_meta_cache'] ?? null );
		self::assertFalse( $captured['update_post_term_cache'] ?? null );
		self::assertSame(
			array(
				'date' => 'ASC',
				'ID'   => 'ASC',
			),
			$captured['orderby'] ?? null
		);
		self::assertSame( array(), RidePosts::for_site()->for_files( array(), 0 ) );
	}
}
