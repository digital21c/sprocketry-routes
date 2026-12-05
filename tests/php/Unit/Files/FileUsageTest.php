<?php
/**
 * Tests for FileUsage: which posts show each file (criterion 1).
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Files\FileUsage;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Upload\NameRules;

/**
 * Counts maps and list-mode posts per file.
 */
#[CoversClass( FileUsage::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Library::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Inspection::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
#[UsesClass( NameRules::class )]
final class FileUsageTest extends FilesTestCase {

	/**
	 * Each file lists the posts that show it once each; list-mode posts are
	 * marked; quoted shortcodes don't count (criterion 1).
	 */
	#[Test]
	public function posts_are_counted_per_file(): void {
		$usage = ( new FileUsage( $this->post_source(), $this->inspector() ) )->by_file();

		self::assertSame(
			array(
				array(
					'id'     => 1,
					'title'  => 'Day 1',
					'status' => 'publish',
					'list'   => false,
					'type'   => 'post',
				),
				array(
					'id'     => 2,
					'title'  => 'Draft with two maps',
					'status' => 'draft',
					'list'   => false,
					'type'   => 'post',
				),
				array(
					'id'     => 3,
					'title'  => 'Trip list',
					'status' => 'publish',
					'list'   => true,
					'type'   => 'post',
				),
			),
			self::at( $usage, 'https://example.test/gpx/taiwan/ride.gpx' )
		);
		self::assertSame( array( 3 ), array_column( self::at( $usage, 'https://example.test/gpx/taiwan/spare.gpx' ), 'id' ) );
		self::assertSame( array( 4 ), array_column( self::at( $usage, 'https://example.test/gpx/japan/tokyo.gpx' ), 'id' ) );
	}

	/**
	 * A post with a map and a list of the same file counts as a map.
	 */
	#[Test]
	public function a_map_outranks_a_list_in_the_same_post(): void {
		$this->posts = array(
			array(
				'id'      => 9,
				'title'   => 'Both',
				'status'  => 'publish',
				'content' => '[gpx-view category="Taiwan"] [gpx-view category="Taiwan" gpx-file="ride.gpx"]',
			),
		);

		$usage = ( new FileUsage( $this->post_source(), $this->inspector() ) )->by_file();

		self::assertFalse( self::at( self::at( $usage, 'https://example.test/gpx/taiwan/ride.gpx' ), 0 )['list'] );
		self::assertTrue( self::at( self::at( $usage, 'https://example.test/gpx/taiwan/spare.gpx' ), 0 )['list'] );
	}

	/**
	 * Each post keeps its type, so pages can be counted as pages (1.0.0).
	 */
	#[Test]
	public function each_post_keeps_its_type(): void {
		$this->posts = array(
			array(
				'id'      => 9,
				'title'   => 'Routes',
				'status'  => 'publish',
				'content' => '[gpx-view category="Taiwan" gpx-file="ride.gpx"]',
				'type'    => 'page',
			),
		);

		$usage = ( new FileUsage( $this->post_source(), $this->inspector() ) )->by_file();

		self::assertSame( 'page', self::at( self::at( $usage, 'https://example.test/gpx/taiwan/ride.gpx' ), 0 )['type'] );
	}

	/**
	 * A post the user can't edit still counts, but without its title or
	 * status (SR-15).
	 */
	#[Test]
	public function posts_the_user_cannot_edit_count_without_their_title(): void {
		$usage = ( new FileUsage( $this->post_source(), $this->inspector(), static fn ( int $id ): bool => 1 !== $id ) )->by_file();
		$ride  = self::array_at( $usage, 'https://example.test/gpx/taiwan/ride.gpx' );

		self::assertSame(
			array(
				'id'     => 1,
				'title'  => 'A post you can\'t edit',
				'status' => '',
				'list'   => false,
				'type'   => 'post',
			),
			$ride[0] ?? null
		);
		$second = $ride[1] ?? null;
		self::assertIsArray( $second );
		self::assertSame( 'Draft with two maps', $second['title'] ?? null );
	}

	/**
	 * With no posts, no file is used.
	 */
	#[Test]
	public function no_posts_means_no_use(): void {
		$this->posts = array();

		self::assertSame( array(), ( new FileUsage( $this->post_source(), $this->inspector() ) )->by_file() );
	}
}
