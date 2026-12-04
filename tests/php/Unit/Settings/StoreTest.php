<?php
/**
 * Tests for stored settings: reading, re-validation, upgrade and saving.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Settings\Store;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;

/**
 * Stored data is re-checked on every read and never breaks a map
 * (settings release criteria 11, 12, 20 and 21).
 */
#[CoversClass( Store::class )]
#[CoversClass( SiteSettings::class )]
#[CoversClass( Provider::class )]
#[CoversClass( Providers::class )]
#[CoversClass( Preset::class )]
#[UsesClass( FieldRules::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
final class StoreTest extends TestCase {

	/**
	 * Stubs the HTML filter used for attributions.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_kses();
	}

	/**
	 * A valid added provider as stored.
	 *
	 * @return array{label: string, url: string, attribution: string, maxZoom: int, apiKey: string, enabled: bool}
	 */
	private static function stored_provider(): array {
		return array(
			'label'       => 'OpenCycleMap',
			'url'         => 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}',
			'attribution' => 'Maps © <a href="https://www.thunderforest.com">Thunderforest</a>',
			'maxZoom'     => 22,
			'apiKey'      => 'abc123def456',
			'enabled'     => true,
		);
	}

	/**
	 * Settings using every part of the format.
	 *
	 * @return SiteSettings
	 */
	private static function full_settings(): SiteSettings {
		$stored = self::stored_provider();

		return SiteSettings::defaults()
			->with_providers(
				array_merge(
					Providers::builtins( array( 'opentopomap' => false ) ),
					array( new Provider( 'thunderforest', $stored['label'], $stored['url'], $stored['attribution'], 22, 'abc123def456', true, false ) )
				)
			)
			->with_display(
				array(
					'color'   => '#ff0000',
					'tiles'   => 'thunderforest',
					'markers' => 'pins',
					'chart'   => false,
				)
			)
			->with_tolerances( 12.5, 2.0 )
			->with_presets( array( 'trip' => new Preset( 'trip', 'Touring', array( 'width' => 8 ) ) ) );
	}

	/**
	 * Nothing saved (0.3.1 and earlier) gives the built-in settings without problems.
	 *
	 * @param mixed $raw Option value meaning "nothing saved".
	 */
	#[Test]
	#[DataProvider( 'nothing_saved' )]
	public function nothing_saved_gives_the_built_in_settings( mixed $raw ): void {
		$site = Store::from_stored( $raw );

		self::assertSame( array(), $site->display );
		self::assertSame( 8.0, $site->lateral );
		self::assertSame( 4.0, $site->elevation );
		self::assertSame( array( 'osm', 'opentopomap', 'cyclosm' ), $site->enabled_provider_keys() );
		self::assertSame( array(), $site->presets );
		self::assertSame( array(), $site->problems );
		self::assertSame( '#8b008b', $site->value( 'color' ) );
		self::assertSame( 'osm', $site->value( 'tiles' ) );
	}

	/**
	 * Option values meaning nothing was saved.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function nothing_saved(): array {
		return array(
			'option absent' => array( false ),
			'null'          => array( null ),
			'empty string'  => array( '' ),
			'empty array'   => array( array() ),
		);
	}

	/**
	 * Settings survive saving and reading unchanged, with the schema version (criterion 21).
	 */
	#[Test]
	public function settings_round_trip_with_the_schema_version(): void {
		$stored = Store::to_stored( self::full_settings() );

		self::assertSame( 1, self::at( $stored, 'version' ) );
		self::assertSame(
			array(
				'osm'         => true,
				'opentopomap' => false,
				'cyclosm'     => true,
			),
			self::at( self::array_at( $stored, 'providers' ), 'builtin' )
		);

		$read = Store::from_stored( $stored );

		self::assertEquals( self::full_settings(), $read );
		self::assertSame( array(), $read->problems );
		self::assertSame( 'thunderforest', $read->value( 'tiles' ) );
	}

	/**
	 * A flat 0.3.x option is read as display defaults (criterion 21).
	 */
	#[Test]
	public function a_flat_older_option_is_upgraded(): void {
		$site = Store::from_stored(
			array(
				'color' => '#123456',
				'width' => 7,
			)
		);

		self::assertSame(
			array(
				'color' => '#123456',
				'width' => 7,
			),
			$site->display
		);
		self::assertSame( array(), $site->problems );
	}

	/**
	 * Damaged settings fall back to the built-in ones and are reported (criterion 20).
	 *
	 * @param mixed  $raw     Option value.
	 * @param string $problem Expected wording.
	 */
	#[Test]
	#[DataProvider( 'damaged_options' )]
	public function damaged_settings_fall_back_and_are_reported( mixed $raw, string $problem ): void {
		$site = Store::from_stored( $raw );

		self::assertSame( array(), $site->display );
		self::assertCount( 1, $site->problems );
		self::assertStringContainsString( $problem, self::at( $site->problems, 0 ) );
	}

	/**
	 * Damaged option values.
	 *
	 * @return array<string, array{mixed, string}>
	 */
	public static function damaged_options(): array {
		return array(
			'text'            => array( 'corrupted', 'damaged' ),
			'number'          => array( 42, 'damaged' ),
			'unknown version' => array( array( 'version' => 9 ), 'unknown version' ),
			'version as text' => array( array( 'version' => '1' ), 'unknown version' ),
		);
	}

	/**
	 * Invalid parts are dropped one by one, each with its own message, and the rest is kept (criterion 20).
	 */
	#[Test]
	public function invalid_parts_are_dropped_one_by_one(): void {
		$provider = self::stored_provider();
		$stored   = array(
			'version'    => 1,
			'display'    => array(
				'color'   => '#ff0000',
				'markers' => 'pins',
				'chart'   => false,
				'width'   => 99,
				'tiles'   => 'google',
				'unknown' => 'x',
				0         => 'numeric key',
			),
			'tolerances' => array(
				'lateral'   => 0.1,
				'elevation' => 2.0,
			),
			'providers'  => array(
				'builtin' => array(
					'opentopomap' => false,
					'cyclosm'     => 'yes',
				),
				'custom'  => array(
					'thunderforest' => $provider,
					'osm'           => $provider,
					'Bad Key'       => $provider,
					'no-array'      => 'x',
					3               => $provider,
					'http'          => array( 'url' => 'http://t.example/{z}/{x}/{y}.png' ) + $provider,
					'scripted'      => array( 'attribution' => '<script>x</script>' ) + $provider,
					'zoom'          => array( 'maxZoom' => 23 ) + $provider,
					'key'           => array( 'apiKey' => 'a b' ) + $provider,
					'label'         => array( 'label' => '' ) + $provider,
					'flag'          => array( 'enabled' => 'yes' ) + $provider,
					'typed'         => array( 'label' => 5 ) + $provider,
					'no-key-field'  => array_diff_key( $provider, array( 'apiKey' => true ) ),
				),
			),
			'presets'    => array(
				'trip'     => array(
					'description' => 'Touring',
					'values'      => array(
						'width' => 8,
						'color' => 'red',
					),
				),
				'Bad Name' => array( 'description' => '' ),
				'no-entry' => 'x',
				'long'     => array( 'description' => str_repeat( 'd', 201 ) ),
				5          => array(),
			),
		);

		$site = Store::from_stored( $stored );

		self::assertSame(
			array(
				'color'   => '#ff0000',
				'markers' => 'pins',
				'chart'   => false,
			),
			$site->display,
			'The invalid width and tiles are dropped.'
		);
		self::assertSame( array( 'osm', 'cyclosm', 'thunderforest', 'no-key-field' ), $site->enabled_provider_keys(), 'A non-boolean flag leaves a built-in provider enabled.' );
		self::assertSame( array( 'trip' ), array_keys( $site->presets ) );
		self::assertSame( array( 'width' => 8 ), self::at( $site->presets, 'trip' )->values );
		self::assertSame( 8.0, $site->lateral );
		self::assertSame( 2.0, $site->elevation );

		$problems = implode( "\n", $site->problems );

		foreach ( array( '"width"', '"tiles"', '"unknown"', '"?"', 'preset "trip"', 'preset "Bad Name"', 'preset "no-entry"', 'preset "long"', 'provider "osm"', 'provider "Bad Key"', 'provider "no-array"', 'provider "?"', 'provider "http"', 'provider "scripted"', 'provider "zoom"', 'provider "key"', 'provider "label"', 'provider "flag"', 'provider "typed"', 'point reduction defaults', 'map provider "cyclosm" is damaged, so it is enabled' ) as $expected ) {
			self::assertStringContainsString( $expected, $problems );
		}

		self::assertStringNotContainsString( 'no-key-field', $problems, 'A missing API key means none.' );
	}

	/**
	 * With every provider disabled, OpenStreetMap is enabled again and reported (criterion 12).
	 */
	#[Test]
	public function a_map_always_has_a_provider(): void {
		$stored = Store::to_stored(
			SiteSettings::defaults()->with_providers(
				Providers::builtins(
					array(
						'osm'         => false,
						'opentopomap' => false,
						'cyclosm'     => false,
					)
				)
			)
		);

		$site = Store::from_stored( $stored );

		self::assertSame( array( 'osm' ), $site->enabled_provider_keys() );
		self::assertStringContainsString( 'OpenStreetMap has been enabled', self::at( $site->problems, 0 ) );
	}

	/**
	 * Damaged containers inside the option are treated as empty.
	 */
	#[Test]
	public function damaged_sections_are_treated_as_empty(): void {
		$site = Store::from_stored(
			array(
				'version'    => 1,
				'display'    => 'x',
				'tolerances' => 'x',
				'providers'  => array(
					'builtin' => 'x',
					'custom'  => 'x',
				),
				'presets'    => 'x',
			)
		);

		self::assertEquals( SiteSettings::defaults(), $site );
	}

	/**
	 * Loading reads the option; saving writes it and reports success.
	 */
	#[Test]
	public function load_and_save_use_the_option(): void {
		$stored = Store::to_stored( self::full_settings() );

		// Once to load, once for the save's version check (SR-22).
		Functions\expect( 'get_option' )->twice()->with( 'sprocketry_routes_settings', false )->andReturn( $stored );
		self::assertEquals( self::full_settings(), ( new Store() )->load() );

		Functions\expect( 'update_option' )->once()->with( 'sprocketry_routes_settings', $stored )->andReturn( true );
		self::assertTrue( ( new Store() )->save( self::full_settings() ) );
	}

	/**
	 * Saving unchanged settings counts as success; a failed write does not.
	 */
	#[Test]
	public function saving_unchanged_settings_succeeds_and_a_failed_write_fails(): void {
		$stored = Store::to_stored( self::full_settings() );

		Functions\when( 'update_option' )->justReturn( false );
		// Each save reads the option for its version check (SR-22), then to confirm.
		Functions\expect( 'get_option' )->times( 4 )->andReturn( $stored, $stored, array(), array() );

		self::assertTrue( ( new Store() )->save( self::full_settings() ), 'WordPress returns false when nothing changed.' );
		self::assertFalse( ( new Store() )->save( self::full_settings() ) );
	}

	/**
	 * Settings saved by a newer version are never overwritten (SR-22).
	 */
	#[Test]
	public function settings_from_a_newer_version_are_not_overwritten(): void {
		Functions\when( 'get_option' )->justReturn( array( 'version' => Store::VERSION + 1 ) );
		Functions\expect( 'update_option' )->never();

		self::assertTrue( ( new Store() )->newer_version_stored() );
		self::assertFalse( ( new Store() )->save( self::full_settings() ) );

		Functions\when( 'get_option' )->justReturn( array( 'version' => '9' ) );
		self::assertFalse( ( new Store() )->newer_version_stored(), 'Only a whole number counts.' );
	}

	/**
	 * Display values equal to the built-in default are not kept.
	 */
	#[Test]
	public function display_values_equal_to_the_built_in_default_are_not_kept(): void {
		$site = SiteSettings::defaults()->with_display(
			array(
				'color'   => '#8b008b',
				'width'   => 6,
				'unknown' => 'x',
			)
		);

		self::assertSame( array( 'width' => 6 ), $site->display );
		self::assertSame( '#8b008b', $site->value( 'color' ) );
	}

	/**
	 * Asking for an unknown setting is a programming error.
	 */
	#[Test]
	public function an_unknown_setting_has_no_value(): void {
		$this->expectException( \LogicException::class );

		SiteSettings::defaults()->value( 'nope' );
	}

	/**
	 * Providers: lookup, the key filled into the URL, and the masked key (criterion 11).
	 */
	#[Test]
	public function providers_fill_in_and_mask_their_key(): void {
		$site     = self::full_settings();
		$provider = $site->provider( 'thunderforest' );

		self::assertNotNull( $provider );
		self::assertNull( $site->provider( 'missing' ) );
		self::assertSame( 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey=abc123def456', $provider->for_browser()['url'] );
		self::assertSame( '••••••456', $provider->masked_key(), 'At most a quarter of the key is shown (code review CR-23).' );
		$keyed = static fn ( string $key ): Provider => new Provider( 'k', 'K', 'https://t.example/{z}/{x}/{y}.png?k={apikey}', 'K', 18, $key, true, false );
		self::assertSame( '••••••', $keyed( 'abc' )->masked_key(), 'A short key is never shown.' );
		self::assertSame( '••••••6789', $keyed( str_repeat( 'x', 16 ) . '6789' )->masked_key(), 'Never more than four characters.' );
		self::assertStringNotContainsString( 'abc123', $provider->masked_key() );
		self::assertSame( '', self::at( Providers::builtins(), 0 )->masked_key() );
		self::assertFalse( $provider->with_enabled( false )->enabled );
		self::assertSame( array( 'osm', 'cyclosm', 'thunderforest' ), array_map( static fn ( Provider $p ): string => $p->key, $site->enabled_providers() ) );
	}
}
