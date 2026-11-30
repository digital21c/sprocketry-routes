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
use Sprocketry\Routes\Settings\Schema;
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
final class ResolverTest extends TestCase {

	/**
	 * Resolver using the real schema.
	 *
	 * @return Resolver
	 */
	private static function resolver(): Resolver {
		return new Resolver( Schema::settings() );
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
		$resolved = self::resolver()->resolve( $stored, array() );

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
		$resolved = self::resolver()->resolve(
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
		$resolver = self::resolver();
		$stored   = array(
			'color' => '#ff0000',
			'width' => 3,
		);

		$overridden = $resolver->resolve(
			$stored,
			array(
				'color' => '#0000FF',
				'width' => '8',
			)
		);
		$plain      = $resolver->resolve( $stored, array() );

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
		$resolved = self::resolver()->resolve( array( 'width' => 3 ), array( 'width' => '99' ) );

		self::assertSame( 3, $resolved->integer( 'width' ) );
		self::assertSame(
			array( 'The shortcode attribute width="99" is not valid (expected a whole number from 1 to 20), so the site-wide value is being used.' ),
			self::messages( $resolved )
		);
	}

	/**
	 * An invalid stored value falls back to the built-in default and is reported.
	 */
	#[Test]
	public function an_invalid_stored_value_falls_back_and_is_reported(): void {
		$resolved = self::resolver()->resolve( array( 'tiles' => 'google' ), array() );

		self::assertSame( 'osm', $resolved->string( 'tiles' ) );
		self::assertSame(
			array( 'The saved site-wide value for "tiles" is invalid, so the built-in default is being used.' ),
			self::messages( $resolved )
		);
	}

	/**
	 * Damaged stored settings (not an array) are ignored and reported.
	 */
	#[Test]
	public function damaged_stored_settings_are_ignored_and_reported(): void {
		$resolved = self::resolver()->resolve( 'corrupted', array() );

		self::assertSame( '#00ff00', $resolved->string( 'color' ) );
		self::assertCount( 1, $resolved->problems );
		self::assertStringContainsString( 'damaged', self::at( self::messages( $resolved ), 0 ) );
	}

	/**
	 * Unknown attributes (e.g. misspellings) are reported; file attributes are not.
	 */
	#[Test]
	public function unknown_attributes_are_reported(): void {
		$resolved = self::resolver()->resolve(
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
	 * Long hostile values are shortened in messages.
	 */
	#[Test]
	public function long_values_are_shortened_in_messages(): void {
		$resolved = self::resolver()->resolve( array(), array( 'color' => str_repeat( 'x', 500 ) ) );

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
		$resolved = self::resolver()->resolve( array(), array() );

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
