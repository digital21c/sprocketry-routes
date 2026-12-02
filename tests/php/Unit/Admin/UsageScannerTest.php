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
use Sprocketry\Routes\Admin\UsageScanner;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Posts are listed when any of their [gpx-view] shortcodes names the value
 * (settings release criteria 13 and 16).
 */
#[CoversClass( UsageScanner::class )]
final class UsageScannerTest extends TestCase {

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
					'content' => "[GPX-VIEW category='Taiwan' gpx-file='c.gpx' TILES=' CycloSM ' preset=trip]",
				),
				array(
					'id'      => 3,
					'title'   => 'Day 3',
					'content' => '[gpx-view category="Taiwan" gpx-file="d.gpx"] [gpx-viewer tiles="cyclosm"] tiles="cyclosm"',
				),
			)
		);
	}

	/**
	 * Matching is per post, trimmed and case-insensitive, with every quoting form.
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
	 * The shortcode reader returns each shortcode's attributes.
	 */
	#[Test]
	public function it_reads_shortcode_attributes(): void {
		self::assertSame(
			array(
				array(),
				array(
					'category' => 'A B',
					'width'    => '5',
				),
			),
			UsageScanner::shortcodes( '[gpx-view] [gpx-view category="A B" width=5]' )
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

		Functions\expect( 'get_posts' )
			->once()
			->with(
				\Mockery::on(
					static fn ( array $query ): bool => 'any' === ( $query['post_type'] ?? null )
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
