<?php
/**
 * Tests for the record of when GPX Viewer's settings were imported (1.0.0).
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Settings\ImportRecord;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Storing the import time, and checking it again when read.
 */
#[CoversClass( ImportRecord::class )]
final class ImportRecordTest extends TestCase {

	/**
	 * The current time used by the tests.
	 */
	private const NOW = 1_796_000_000;

	/**
	 * The stored option.
	 *
	 * @var mixed
	 */
	private mixed $stored = false;

	/**
	 * Arguments of the last update_option() call.
	 *
	 * @var list<mixed>
	 */
	private array $written = array();

	/**
	 * Stubs the Options API over $stored.
	 */
	protected function setUp(): void {
		parent::setUp();

		Functions\when( 'get_option' )->alias( fn ( string $name ): mixed => ImportRecord::OPTION === $name ? $this->stored : false );
		Functions\when( 'update_option' )->alias(
			function ( string $name, mixed $value, bool $autoload ): bool {
				$this->written = array( $name, $value, $autoload );
				$this->stored  = $value;
				return true;
			}
		);
	}

	/**
	 * Recording stores the time in its own option, not autoloaded.
	 */
	#[Test]
	public function recording_stores_the_time(): void {
		self::assertTrue( ImportRecord::record( self::NOW ) );
		self::assertSame( array( 'sprocketry_routes_gpx_viewer_imported', self::NOW, false ), $this->written );
		self::assertSame( self::NOW, ImportRecord::when( self::NOW ) );
	}

	/**
	 * Plausible stored times are read back, whether stored as a number or text.
	 *
	 * @param mixed $stored   Stored value.
	 * @param int   $expected Time read back.
	 */
	#[Test]
	#[DataProvider( 'plausible_times' )]
	public function plausible_times_are_read( mixed $stored, int $expected ): void {
		$this->stored = $stored;

		self::assertSame( $expected, ImportRecord::when( self::NOW ) );
	}

	/**
	 * Stored values that are plausible times.
	 *
	 * @return array<string, array{mixed, int}>
	 */
	public static function plausible_times(): array {
		return array(
			'a number'                => array( self::NOW - 5, self::NOW - 5 ),
			'text from the database'  => array( (string) self::NOW, self::NOW ),
			'the lowest time'         => array( 1, 1 ),
			'the lowest time as text' => array( '1', 1 ),
			'a day ahead'             => array( self::NOW + 86400, self::NOW + 86400 ),
			'a day ahead as text'     => array( (string) ( self::NOW + 86400 ), self::NOW + 86400 ),
		);
	}

	/**
	 * Anything else counts as never imported.
	 *
	 * @param mixed $stored Stored value.
	 */
	#[Test]
	#[DataProvider( 'implausible_values' )]
	public function implausible_values_count_as_never_imported( mixed $stored ): void {
		$this->stored = $stored;

		self::assertNull( ImportRecord::when( self::NOW ) );
	}

	/**
	 * Stored values that are not plausible times.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function implausible_values(): array {
		return array(
			'never imported'           => array( false ),
			'zero'                     => array( 0 ),
			'zero as text'             => array( '0' ),
			'negative'                 => array( -5 ),
			'negative as text'         => array( '-5' ),
			'just over a day ahead'    => array( self::NOW + 86401 ),
			'just over as text'        => array( (string) ( self::NOW + 86401 ) ),
			'empty text'               => array( '' ),
			'a leading zero'           => array( '0123' ),
			'spaces'                   => array( ' 123' ),
			'a trailing newline'       => array( "123\n" ),
			'letters'                  => array( '12a' ),
			'a decimal'                => array( '12.5' ),
			'a float'                  => array( 12.5 ),
			'true'                     => array( true ),
			'an array'                 => array( array( self::NOW ) ),
			'twelve digits'            => array( '100000000000' ),
			'huge'                     => array( str_repeat( '9', 40 ) ),
			'markup'                   => array( '<script>alert(1)</script>' ),
			'eleven digits, in future' => array( '10000000000' ),
		);
	}
}
