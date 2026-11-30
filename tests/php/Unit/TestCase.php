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
