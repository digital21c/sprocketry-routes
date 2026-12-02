<?php
/**
 * Base class for unit tests.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit;

use Brain\Monkey;
use Brain\Monkey\Functions;
use Mockery\Adapter\Phpunit\MockeryPHPUnitIntegration;
use PHPUnit\Framework\TestCase as PHPUnitTestCase;
use Sprocketry\Routes\Tests\Support\WordPressShortcodes;

/**
 * Sets up and tears down Brain Monkey around every test so WordPress
 * functions, actions and filters can be mocked and verified.
 */
abstract class TestCase extends PHPUnitTestCase {

	use MockeryPHPUnitIntegration;

	/**
	 * Absolute path of the plugin directory.
	 */
	protected const PLUGIN_DIR = __DIR__ . '/../../../plugin';

	/**
	 * Starts Brain Monkey before each test.
	 */
	protected function setUp(): void {
		parent::setUp();
		Monkey\setUp();

		// Translation and escaping behave as in WordPress with no translations loaded.
		Functions\stubTranslationFunctions();
		Functions\stubEscapeFunctions();
		Functions\when( 'wp_json_encode' )->alias(
			static fn ( mixed $data, int $flags = 0 ): string|false => json_encode( $data, $flags )
		);
		Functions\when( 'number_format_i18n' )->alias(
			static fn ( float|int $number, int $decimals = 0 ): string => number_format( $number, $decimals )
		);
	}

	/**
	 * Stands in for wp_kses() and wp_strip_all_tags() with the one rule the
	 * plugin uses: links with an http(s) href are kept, every other tag and
	 * attribute is removed.
	 */
	protected static function stub_kses(): void {
		Functions\when( 'wp_strip_all_tags' )->alias( static fn ( string $text ): string => strip_tags( $text ) );
		Functions\when( 'wp_kses' )->alias(
			static fn ( string $html ): string => (string) preg_replace_callback(
				'/<[^>]*>?/',
				static fn ( array $tag ): string => 1 === preg_match( '#^(?:<a href="https?://[^"<>]*">|</a>)$#', $tag[0] ) ? $tag[0] : '',
				$html
			)
		);
	}

	/**
	 * Stands in for WordPress's shortcode parser with copies of its own
	 * functions (see tests/php/Support/WordPressShortcodes.php).
	 */
	protected static function stub_shortcode_parser(): void {
		Functions\when( 'get_shortcode_regex' )->alias( static fn ( array $tags ): string => WordPressShortcodes::regex( array_values( array_filter( $tags, 'is_string' ) ) ) );
		Functions\when( 'shortcode_parse_atts' )->alias( static fn ( string $text ): array|string => WordPressShortcodes::parse_atts( $text ) );
	}

	/**
	 * Returns an array element after asserting that it exists.
	 *
	 * Keeps tests honest under PHPStan's strict array-offset checks: a missing
	 * key fails the test instead of yielding null.
	 *
	 * @template T
	 * @param array<array-key, T> $data Array to read.
	 * @param array-key           $key  Key that must exist.
	 * @return T
	 */
	protected static function at( array $data, string|int $key ): mixed {
		self::assertArrayHasKey( $key, $data );

		return $data[ $key ];
	}

	/**
	 * Returns a nested array after asserting that it exists and is an array.
	 *
	 * @param mixed     $data Value expected to be an array.
	 * @param array-key $key  Key that must exist and hold an array.
	 * @return array<mixed>
	 */
	protected static function array_at( mixed $data, string|int $key ): array {
		self::assertIsArray( $data );
		$value = self::at( $data, $key );
		self::assertIsArray( $value );

		return $value;
	}

	/**
	 * Resets Brain Monkey after each test, verifying mock expectations.
	 */
	protected function tearDown(): void {
		Monkey\tearDown();
		parent::tearDown();
	}
}
