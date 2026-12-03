<?php
/**
 * Tests for settings resolution.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use PHPUnit\Framework\Attributes\CoversClass;
use Sprocketry\Routes\Tiles\Providers;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Settings\Problem;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Settings\Store;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Verifies the three-layer precedence and that invalid values never win.
 */
#[CoversClass( Resolver::class )]
#[CoversClass( Resolved::class )]
#[CoversClass( Problem::class )]
#[CoversClass( Setting::class )]
#[CoversClass( Schema::class )]
#[UsesClass( Providers::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Preset::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Store::class )]
#[UsesClass( FieldRules::class )]
final class ResolverTest extends TestCase {

	/**
	 * Resolves settings from a stored option value, read as the plugin reads it.
	 *
	 * @param mixed                 $stored     Option value.
	 * @param array<string, string> $attributes Shortcode attributes.
	 * @return Resolved
	 */
	private static function resolve( mixed $stored, array $attributes ): Resolved {
		return ( new Resolver() )->resolve( Store::from_stored( $stored ), $attributes );
	}

	/**
	 * Messages of a result's problems.
	 *
	 * @param Resolved $resolved Result.
	 * @return list<string>
	 */
	private static function messages( Resolved $resolved ): array {
		return array_map( static fn ( Problem $problem ): string => $problem->message, $resolved->problems );
	}

	/**
	 * With nothing stored and no attributes, the built-in defaults apply without problems.
	 *
	 * @param mixed $stored Option value meaning "nothing saved".
	 */
	#[Test]
	#[DataProvider( 'nothing_stored' )]
	public function it_uses_built_in_defaults_when_nothing_is_set( mixed $stored ): void {
		$resolved = self::resolve( $stored, array() );

		self::assertSame( '#00ff00', $resolved->string( 'color' ) );
		self::assertSame( 5, $resolved->integer( 'width' ) );
		self::assertTrue( $resolved->switch( 'chart' ) );
		self::assertSame( array(), $resolved->problems );
	}

	/**
	 * Option values that mean nothing has been saved.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function nothing_stored(): array {
		return array(
			'option absent' => array( false ),
			'null'          => array( null ),
			'empty string'  => array( '' ),
			'empty array'   => array( array() ),
		);
	}

	/**
	 * Valid stored site-wide values override the built-in defaults.
	 */
	#[Test]
	public function site_wide_values_override_defaults(): void {
		$resolved = self::resolve(
			array(
				'color' => '#ff0000',
				'chart' => false,
			),
			array()
		);

		self::assertSame( '#ff0000', $resolved->string( 'color' ) );
		self::assertFalse( $resolved->switch( 'chart' ) );
		self::assertSame( array(), $resolved->problems );
	}

	/**
	 * Valid shortcode attributes override both lower layers, for that viewer only.
	 */
	#[Test]
	public function shortcode_attributes_override_site_wide_values(): void {
		$stored = array(
			'color' => '#ff0000',
			'width' => 3,
		);

		$overridden = self::resolve(
			$stored,
			array(
				'color' => '#0000FF',
				'width' => '8',
			)
		);
		$plain      = self::resolve( $stored, array() );

		self::assertSame( '#0000ff', $overridden->string( 'color' ) );
		self::assertSame( 8, $overridden->integer( 'width' ) );
		self::assertSame( '#ff0000', $plain->string( 'color' ) );
		self::assertSame( 3, $plain->integer( 'width' ) );
	}

	/**
	 * An invalid shortcode attribute falls back to the site-wide value and is reported.
	 */
	#[Test]
	public function an_invalid_attribute_falls_back_and_is_reported(): void {
		$resolved = self::resolve( array( 'width' => 3 ), array( 'width' => '99' ) );

		self::assertSame( 3, $resolved->integer( 'width' ) );
		self::assertSame(
			array( 'The shortcode attribute width="99" is not valid (expected a whole number from 1 to 20), so the site-wide value is being used.' ),
			self::messages( $resolved )
		);
	}

	/**
	 * Unknown attributes (e.g. misspellings) are reported; file attributes are not.
	 */
	#[Test]
	public function unknown_attributes_are_reported(): void {
		$resolved = self::resolve(
			array(),
			array(
				'category' => 'Taiwan',
				'gpx-file' => 'a.gpx',
				'colour'   => '#ff0000',
			)
		);

		self::assertSame( '#00ff00', $resolved->string( 'color' ) );
		self::assertSame(
			array( 'The shortcode attribute "colour" is not recognised and has been ignored. Check its spelling.' ),
			self::messages( $resolved )
		);
	}

	/**
	 * A preset sits between the site-wide settings and the shortcode
	 * (settings release criterion 14).
	 */
	#[Test]
	public function a_preset_overrides_site_wide_values_and_attributes_override_the_preset(): void {
		$site     = SiteSettings::defaults()
			->with_display(
				array(
					'color' => '#ff0000',
					'width' => 3,
				)
			)
			->with_presets(
				array(
					'trip' => new Preset(
						'trip',
						'Touring',
						array(
							'color'   => '#0000ff',
							'markers' => 'pins',
						)
					),
				)
			);
		$resolver = new Resolver();

		$with_preset = $resolver->resolve( $site, array( 'preset' => ' Trip ' ) );
		$overridden  = $resolver->resolve(
			$site,
			array(
				'preset' => 'trip',
				'color'  => '#00ff00',
			)
		);

		self::assertSame( '#0000ff', $with_preset->string( 'color' ) );
		self::assertSame( 'pins', $with_preset->string( 'markers' ) );
		self::assertSame( 3, $with_preset->integer( 'width' ), 'Unset preset options use the site-wide setting.' );
		self::assertSame( array(), $with_preset->problems );
		self::assertSame( '#00ff00', $overridden->string( 'color' ) );
		self::assertSame( 'pins', $overridden->string( 'markers' ) );

		// Code review CR-34: an invalid attribute names the layer actually used.
		$invalid = $resolver->resolve(
			$site,
			array(
				'preset' => 'trip',
				'color'  => 'blue',
				'width'  => '99',
			)
		);

		self::assertSame( '#0000ff', $invalid->string( 'color' ) );
		self::assertSame(
			array(
				'The shortcode attribute color="blue" is not valid (expected a colour such as #00ff00), so the value from preset "trip" is being used.',
				'The shortcode attribute width="99" is not valid (expected a whole number from 1 to 20), so the site-wide value is being used.',
			),
			array_map( static fn ( Problem $problem ): string => $problem->message, $invalid->problems )
		);
	}

	/**
	 * An unknown preset falls back to the site-wide settings with an editor
	 * notice (settings release criteria 16 and 17).
	 */
	#[Test]
	public function an_unknown_preset_falls_back_and_is_reported(): void {
		$site     = SiteSettings::defaults()->with_display( array( 'width' => 3 ) );
		$resolved = ( new Resolver() )->resolve( $site, array( 'preset' => 'missing' ) );

		self::assertSame( 3, $resolved->integer( 'width' ) );
		self::assertSame(
			array( 'The preset "missing" does not exist, so the site-wide settings are being used. Check its spelling, or add it under Settings → Sprocketry Routes.' ),
			self::messages( $resolved )
		);
	}

	/**
	 * The tiles attribute accepts an added provider, and a disabled provider falls back
	 * to the default with an editor notice (settings release criteria 9 and 13).
	 */
	#[Test]
	public function tiles_follows_the_enabled_providers(): void {
		$added = new Provider( 'thunderforest', 'OpenCycleMap', 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}', 'Thunderforest', 22, 'abc', true, false );
		$site  = SiteSettings::defaults()->with_providers( array_merge( Providers::builtins( array( 'cyclosm' => false ) ), array( $added ) ) );

		$added_map    = ( new Resolver() )->resolve( $site, array( 'tiles' => 'thunderforest' ) );
		$disabled_map = ( new Resolver() )->resolve( $site, array( 'tiles' => 'cyclosm' ) );

		self::assertSame( 'thunderforest', $added_map->string( 'tiles' ) );
		self::assertSame( 'osm', $disabled_map->string( 'tiles' ) );
		self::assertSame(
			array( 'The shortcode attribute tiles="cyclosm" is not valid (expected one of: osm, opentopomap, thunderforest), so the site-wide value is being used.' ),
			self::messages( $disabled_map )
		);
	}

	/**
	 * Long hostile values are shortened in messages.
	 */
	#[Test]
	public function long_values_are_shortened_in_messages(): void {
		$resolved = self::resolve( array(), array( 'color' => str_repeat( 'x', 500 ) ) );

		$message = self::at( self::messages( $resolved ), 0 );

		self::assertStringContainsString( str_repeat( 'x', 57 ) . '…', $message );
		self::assertStringNotContainsString( str_repeat( 'x', 58 ), $message );
	}

	/**
	 * Typed accessors refuse unknown keys or the wrong type.
	 *
	 * @param string $accessor Accessor method.
	 * @param string $key      Setting key.
	 */
	#[Test]
	#[DataProvider( 'mismatched_accessors' )]
	public function typed_accessors_reject_mismatches( string $accessor, string $key ): void {
		$resolved = self::resolve( array(), array() );

		$this->expectException( \LogicException::class );

		match ( $accessor ) {
			'string'  => $resolved->string( $key ),
			'integer' => $resolved->integer( $key ),
			default   => $resolved->switch( $key ),
		};
	}

	/**
	 * Accessor calls that must fail.
	 *
	 * @return array<string, array{string, string}>
	 */
	public static function mismatched_accessors(): array {
		return array(
			'string of an integer' => array( 'string', 'width' ),
			'integer of a string'  => array( 'integer', 'color' ),
			'switch of a string'   => array( 'switch', 'color' ),
			'unknown key'          => array( 'string', 'nope' ),
		);
	}
}
