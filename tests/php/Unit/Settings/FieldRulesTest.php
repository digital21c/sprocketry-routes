<?php
/**
 * Tests for the settings page's field rules.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Providers;

/**
 * Valid values, each boundary, values just outside, wrong types, empty and
 * hostile values for every rule (settings release criteria 8, 10 and 15).
 */
#[CoversClass( FieldRules::class )]
#[UsesClass( Setting::class )]
#[UsesClass( Providers::class )]
final class FieldRulesTest extends TestCase {

	/**
	 * Stubs the HTML filter used for attributions.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_kses();
	}

	/**
	 * Provider and preset names.
	 *
	 * @param string $name  Name.
	 * @param bool   $valid Whether it is allowed.
	 */
	#[Test]
	#[DataProvider( 'identifiers' )]
	public function identifiers_follow_the_naming_rule( string $name, bool $valid ): void {
		self::assertSame( $valid, ! is_string( FieldRules::identifier_problem( $name ) ) );
	}

	/**
	 * Names to check.
	 *
	 * @return array<string, array{string, bool}>
	 */
	public static function identifiers(): array {
		return array(
			'one letter'         => array( 'a', true ),
			'digits and hyphens' => array( 'trip-2026', true ),
			'40 characters'      => array( str_repeat( 'a', 40 ), true ),
			'41 characters'      => array( str_repeat( 'a', 41 ), false ),
			'empty'              => array( '', false ),
			'capitals'           => array( 'Trip', false ),
			'leading hyphen'     => array( '-trip', false ),
			'trailing hyphen'    => array( 'trip-', false ),
			'space'              => array( 'my trip', false ),
			'path traversal'     => array( '../trip', false ),
			'script'             => array( '<script>', false ),
			'underscore'         => array( 'my_trip', false ),
			'non-ASCII'          => array( 'tréip', false ),
		);
	}

	/**
	 * Plain text fields.
	 *
	 * @param string $text     Text.
	 * @param bool   $required Whether the field is required.
	 * @param bool   $valid    Whether it is allowed.
	 */
	#[Test]
	#[DataProvider( 'texts' )]
	public function text_is_single_line_and_limited( string $text, bool $required, bool $valid ): void {
		self::assertSame( $valid, ! is_string( FieldRules::text_problem( $text, 10, $required ) ) );
	}

	/**
	 * Texts to check, with a limit of 10 characters.
	 *
	 * @return array<string, array{string, bool, bool}>
	 */
	public static function texts(): array {
		return array(
			'short'            => array( 'Touring', true, true ),
			'10 characters'    => array( '0123456789', true, true ),
			'11 characters'    => array( '01234567890', true, false ),
			'10 multibyte'     => array( str_repeat( 'é', 10 ), true, true ),
			'empty, required'  => array( '', true, false ),
			'spaces, required' => array( '   ', true, false ),
			'empty, optional'  => array( '', false, true ),
			'line break'       => array( "a\nb", false, false ),
			'tab'              => array( "a\tb", false, false ),
			'invalid UTF-8'    => array( "\xff", false, false ),
		);
	}

	/**
	 * Tile URL templates.
	 *
	 * @param string $url   Template.
	 * @param bool   $valid Whether it is allowed.
	 */
	#[Test]
	#[DataProvider( 'urls' )]
	public function tile_urls_must_be_https_templates( string $url, bool $valid ): void {
		$problem = FieldRules::tile_url_problem( $url );

		self::assertSame( $valid, ! is_string( $problem ) );

		if ( ! $valid ) {
			self::assertStringContainsString( 'https://', (string) $problem );
		}
	}

	/**
	 * Templates to check.
	 *
	 * @return array<string, array{string, bool}>
	 */
	public static function urls(): array {
		return array(
			'OpenStreetMap'       => array( 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', true ),
			'subdomains'          => array( 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', true ),
			'API key and retina'  => array( 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}{r}.png?apikey={apikey}', true ),
			'port'                => array( 'https://tiles.example.com:8443/{z}/{x}/{y}.png', true ),
			'500 characters'      => array( 'https://t.example/{z}/{x}/{y}/' . str_repeat( 'a', 500 - 30 ), true ),
			'501 characters'      => array( 'https://t.example/{z}/{x}/{y}/' . str_repeat( 'a', 501 - 30 ), false ),
			'http'                => array( 'http://tile.openstreetmap.org/{z}/{x}/{y}.png', false ),
			'no {z}'              => array( 'https://t.example/{x}/{y}.png', false ),
			'no {x}'              => array( 'https://t.example/{z}/{y}.png', false ),
			'no {y}'              => array( 'https://t.example/{z}/{x}.png', false ),
			'unknown placeholder' => array( 'https://t.example/{z}/{x}/{y}.png?k={key}', false ),
			'quote'               => array( 'https://t.example/{z}/{x}/{y}.png"onerror="x', false ),
			'angle brackets'      => array( 'https://t.example/{z}/{x}/{y}<script>', false ),
			'space'               => array( 'https://t.example/{z}/{x}/{y} .png', false ),
			'javascript'          => array( 'javascript:alert(1)//{z}{x}{y}', false ),
			'no host'             => array( 'https:///{z}/{x}/{y}.png', false ),
			'empty'               => array( '', false ),
		);
	}

	/**
	 * Attribution text.
	 *
	 * @param string $attribution Attribution.
	 * @param bool   $valid       Whether it is allowed.
	 */
	#[Test]
	#[DataProvider( 'attributions' )]
	public function attributions_allow_text_and_links_only( string $attribution, bool $valid ): void {
		self::assertSame( $valid, ! is_string( FieldRules::attribution_problem( $attribution ) ) );
	}

	/**
	 * Attributions to check.
	 *
	 * @return array<string, array{string, bool}>
	 */
	public static function attributions(): array {
		return array(
			'plain text'       => array( '© Thunderforest', true ),
			'link'             => array( 'Maps © <a href="https://www.thunderforest.com">Thunderforest</a>', true ),
			'1000 characters'  => array( str_repeat( 'a', 1000 ), true ),
			'1001 characters'  => array( str_repeat( 'a', 1001 ), false ),
			'empty'            => array( '', false ),
			'only a bare link' => array( '<a href="https://x.example"></a>', false ),
			'script'           => array( 'Maps <script>alert(1)</script>', false ),
			'javascript link'  => array( '<a href="javascript:alert(1)">x</a>', false ),
			'event handler'    => array( '<a href="https://x.example" onclick="x()">x</a>', false ),
			'image'            => array( 'Maps <img src="https://x.example/a.png">', false ),
		);
	}

	/**
	 * API keys.
	 *
	 * @param string $key   Key.
	 * @param bool   $valid Whether it is allowed.
	 */
	#[Test]
	#[DataProvider( 'api_keys' )]
	public function api_keys_use_safe_characters_only( string $key, bool $valid ): void {
		self::assertSame( $valid, ! is_string( FieldRules::api_key_problem( $key ) ) );
	}

	/**
	 * Keys to check.
	 *
	 * @return array<string, array{string, bool}>
	 */
	public static function api_keys(): array {
		return array(
			'empty'          => array( '', true ),
			'typical'        => array( 'a1b2c3d4e5f6.g_h~i-j', true ),
			'200 characters' => array( str_repeat( 'k', 200 ), true ),
			'201 characters' => array( str_repeat( 'k', 201 ), false ),
			'space'          => array( 'abc def', false ),
			'ampersand'      => array( 'abc&x=1', false ),
			'quote'          => array( 'abc"', false ),
			'script'         => array( '<script>', false ),
		);
	}

	/**
	 * Whole numbers in a range.
	 */
	#[Test]
	public function integers_are_read_within_range(): void {
		self::assertSame( 1, FieldRules::integer( '1', 1, 22 ) );
		self::assertSame( 22, FieldRules::integer( 22, 1, 22 ) );
		self::assertNull( FieldRules::integer( '0', 1, 22 ) );
		self::assertNull( FieldRules::integer( '23', 1, 22 ) );
		self::assertNull( FieldRules::integer( '12.5', 1, 22 ) );
		self::assertNull( FieldRules::integer( '', 1, 22 ) );
		self::assertNull( FieldRules::integer( null, 1, 22 ) );
		self::assertNull( FieldRules::integer( array( 5 ), 1, 22 ) );
	}

	/**
	 * Point reduction tolerances (settings release criterion 8).
	 *
	 * @param mixed      $raw      Raw value.
	 * @param float|null $expected Tolerance, or null if rejected.
	 */
	#[Test]
	#[DataProvider( 'tolerances' )]
	public function tolerances_are_half_a_metre_to_fifty( mixed $raw, ?float $expected ): void {
		self::assertSame( $expected, FieldRules::tolerance( $raw ) );
	}

	/**
	 * Tolerances to check.
	 *
	 * @return array<string, array{mixed, float|null}>
	 */
	public static function tolerances(): array {
		return array(
			'lower bound'        => array( '0.5', 0.5 ),
			'upper bound'        => array( '50', 50.0 ),
			'two decimals'       => array( ' 12.25 ', 12.25 ),
			'integer'            => array( 8, 8.0 ),
			'float'              => array( 4.0, 4.0 ),
			'just below'         => array( '0.49', null ),
			'just above'         => array( '50.01', null ),
			'three decimals'     => array( '1.125', null ),
			'negative'           => array( '-1', null ),
			'comma decimal'      => array( '1,5', null ),
			'unit'               => array( '8m', null ),
			'empty'              => array( '', null ),
			'null'               => array( null, null ),
			'boolean'            => array( true, null ),
			'huge'               => array( '99999999', null ),
			'float out of range' => array( 50.5, null ),
		);
	}

	/**
	 * Built-in provider names are recognised.
	 */
	#[Test]
	public function built_in_providers_are_recognised(): void {
		self::assertTrue( FieldRules::is_builtin_provider( 'osm' ) );
		self::assertFalse( FieldRules::is_builtin_provider( 'thunderforest' ) );
	}
}
