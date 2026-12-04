<?php
/**
 * Tests for the settings schema and the tile provider list.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Providers;

/**
 * Locks the approved settings and defaults (single-map viewer design note, section 3).
 */
#[CoversClass( Schema::class )]
#[CoversClass( Setting::class )]
#[CoversClass( Providers::class )]
final class SchemaTest extends TestCase {

	/**
	 * The schema contains exactly the approved settings with the approved defaults.
	 */
	#[Test]
	public function it_defines_the_approved_settings_and_defaults(): void {
		$defaults = array_map(
			static fn ( Setting $setting ): string|int|bool => $setting->default_value,
			Schema::settings()
		);

		self::assertSame(
			array(
				'color'              => '#8b008b',
				'width'              => 5,
				'map-height'         => 400,
				'tiles'              => 'osm',
				'distance-unit'      => 'km',
				'elevation-unit'     => 'm',
				'min-elevation-span' => 10,
				'chart'              => true,
				'stats'              => true,
				'download'           => true,
				'markers'            => 'dots',
				'scroll'             => 'modifier',
				'gradient'           => false,
				'gradient-track'     => false,
				'distance-markers'   => true,
				'arrows'             => true,
				'unit-switch'        => true,
			),
			$defaults
		);
	}

	/**
	 * Every built-in default passes its own validation.
	 */
	#[Test]
	public function every_default_is_valid(): void {
		foreach ( Schema::settings() as $key => $setting ) {
			self::assertSame( $setting->default_value, $setting->normalise( $setting->default_value ), $key );
		}
	}

	/**
	 * The approved numeric ranges are in force.
	 */
	#[Test]
	public function it_uses_the_approved_ranges(): void {
		$settings = Schema::settings();

		self::assertSame( array( 1, 20 ), array( self::at( $settings, 'width' )->min, self::at( $settings, 'width' )->max ) );
		self::assertSame( array( 150, 1200 ), array( self::at( $settings, 'map-height' )->min, self::at( $settings, 'map-height' )->max ) );
		self::assertSame( array( 1, 1000 ), array( self::at( $settings, 'min-elevation-span' )->min, self::at( $settings, 'min-elevation-span' )->max ) );
	}

	/**
	 * The three approved providers are offered, all over HTTPS with attribution.
	 */
	#[Test]
	public function it_offers_the_three_approved_tile_providers(): void {
		self::assertSame( array( 'osm', 'opentopomap', 'cyclosm' ), Providers::keys() );
		self::assertSame( Providers::keys(), self::at( Schema::settings(), 'tiles' )->choices );

		foreach ( Providers::all() as $key => $provider ) {
			self::assertStringStartsWith( 'https://', $provider['url'], $key );
			self::assertStringContainsString( '{z}', $provider['url'], $key );
			self::assertStringContainsString( 'OpenStreetMap', $provider['attribution'], $key );
			self::assertGreaterThan( 10, $provider['maxZoom'], $key );
		}

		// OpenStreetMap asks sites not to use the old a/b/c subdomains.
		self::assertSame( 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', self::at( self::at( Providers::all(), 'osm' ), 'url' ) );
	}
}
