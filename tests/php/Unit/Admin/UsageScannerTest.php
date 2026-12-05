<?php
/**
 * Tests for finding posts that use a provider or preset.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Admin\PostSource;
use Sprocketry\Routes\Admin\UsageScanner;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Posts are listed when any of their [gpx-view] shortcodes names the value
 * (settings release criteria 13 and 16).
 */
#[CoversClass( UsageScanner::class )]
#[CoversClass( PostSource::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( MapInspector::class )]
final class UsageScannerTest extends TestCase {

	/**
	 * Uses WordPress's shortcode parser.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_shortcode_parser();
	}

	/**
	 * A scanner over fixed posts.
	 *
	 * @return UsageScanner
	 */
	private static function scanner(): UsageScanner {
		return new UsageScanner(
			static fn (): array => array(
				array(
					'id'      => 1,
					'title'   => 'Day 1',
					'content' => 'Intro [gpx-view category="Taiwan" gpx-file="a.gpx" tiles="cyclosm"] and [gpx-view category="Taiwan" gpx-file="b.gpx" tiles="cyclosm"]',
				),
				array(
					'id'      => 2,
					'title'   => 'Day 2',
					'content' => "[gpx-view category='Taiwan' gpx-file='c.gpx' TILES=' CycloSM ' preset=trip]",
				),
				array(
					'id'      => 3,
					'title'   => 'Day 3',
					'content' => '[gpx-view category="Taiwan" gpx-file="d.gpx"] [gpx-viewer tiles="cyclosm"] [GPX-VIEW tiles="cyclosm"] [[gpx-view tiles="cyclosm"]] tiles="cyclosm"',
				),
			)
		);
	}

	/**
	 * Matching is per post, trimmed and case-insensitive, with every quoting
	 * form. As in WordPress, the tag itself is case-sensitive, and escaped
	 * shortcodes are text.
	 */
	#[Test]
	public function it_lists_each_post_using_a_value_once(): void {
		self::assertSame(
			array(
				array(
					'id'    => 1,
					'title' => 'Day 1',
				),
				array(
					'id'    => 2,
					'title' => 'Day 2',
				),
			),
			self::scanner()->posts_using( 'tiles', 'cyclosm' )
		);
		self::assertSame( array( 2 ), array_column( self::scanner()->posts_using( 'preset', 'trip' ), 'id' ) );
		self::assertSame( array(), self::scanner()->posts_using( 'preset', 'missing' ) );
	}

	/**
	 * Each loaded post keeps its type, so pages can be counted as pages (1.0.0).
	 */
	#[Test]
	public function the_post_source_keeps_each_type(): void {
		Functions\when( 'get_post_types' )->justReturn(
			array(
				'post' => 'post',
				'page' => 'page',
			)
		);
		Functions\when( 'get_posts' )->justReturn(
			array(
				new \WP_Post(
					(object) array(
						'ID'           => 8,
						'post_title'   => 'Routes',
						'post_content' => '[gpx-view category="x" gpx-file="y.gpx"]',
						'post_type'    => 'page',
					)
				),
			)
		);

		self::assertSame(
			array(
				array(
					'id'      => 8,
					'title'   => 'Routes',
					'status'  => 'publish',
					'content' => '[gpx-view category="x" gpx-file="y.gpx"]',
					'type'    => 'page',
				),
			),
			PostSource::posts()
		);
	}

	/**
	 * The site scanner reads posts and pages in every status that can be shown.
	 */
	#[Test]
	public function the_site_scanner_reads_posts(): void {
		$post = new \WP_Post(
			(object) array(
				'ID'           => 7,
				'post_title'   => 'Trip',
				'post_content' => '[gpx-view category="x" gpx-file="y.gpx" preset="trip"]',
			)
		);

		// SR-18: every type with an editor screen, synced patterns included,
		// not only the types search covers; never attachments.
		Functions\when( 'get_post_types' )->justReturn(
			array(
				'post'       => 'post',
				'page'       => 'page',
				'attachment' => 'attachment',
				'wp_block'   => 'wp_block',
			)
		);
		Functions\expect( 'get_posts' )
			->once()
			->with(
				\Mockery::on(
					static fn ( array $query ): bool => array( 'post', 'page', 'wp_block' ) === ( $query['post_type'] ?? null )
						&& -1 === ( $query['posts_per_page'] ?? null )
						&& is_array( $query['post_status'] ?? null ) && in_array( 'draft', $query['post_status'], true )
						&& 'gpx-view' === ( $query['s'] ?? null )
				)
			)
			->andReturn( array( $post ) );

		self::assertSame(
			array(
				array(
					'id'    => 7,
					'title' => 'Trip',
				),
			),
			UsageScanner::for_site()->posts_using( 'preset', 'trip' )
		);
	}
}
