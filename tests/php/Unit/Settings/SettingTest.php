<?php
/**
 * Tests for setting definitions and their validation.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Settings;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Tests\Unit\TestCase;

/**
 * Checks each setting type at, inside and just outside its limits, with wrong
 * types, empty values and hostile values (CLAUDE.md, "Testing data integrity").
 */
#[CoversClass( Setting::class )]
final class SettingTest extends TestCase {

	/**
	 * Valid colours are normalised to lowercase.
	 *
	 * @param mixed  $raw      Raw value.
	 * @param string $expected Normalised value.
	 */
	#[Test]
	#[DataProvider( 'valid_colours' )]
	public function it_accepts_valid_colours( mixed $raw, string $expected ): void {
		self::assertSame( $expected, Setting::colour( 'color', '#00ff00' )->normalise( $raw ) );
	}

	/**
	 * Valid colour values.
	 *
	 * @return array<string, array{mixed, string}>
	 */
	public static function valid_colours(): array {
		return array(
			'six digits'         => array( '#00ff00', '#00ff00' ),
			'three digits'       => array( '#0f0', '#0f0' ),
			'uppercase'          => array( '#C0FFEE', '#c0ffee' ),
			'surrounding spaces' => array( '  #abc ', '#abc' ),
		);
	}

	/**
	 * Invalid colours are rejected.
	 *
	 * @param mixed $raw Raw value.
	 */
	#[Test]
	#[DataProvider( 'invalid_colours' )]
	public function it_rejects_invalid_colours( mixed $raw ): void {
		self::assertNull( Setting::colour( 'color', '#00ff00' )->normalise( $raw ) );
	}

	/**
	 * Invalid colour values.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function invalid_colours(): array {
		return array(
			'empty'         => array( '' ),
			'no hash'       => array( '00ff00' ),
			'named colour'  => array( 'green' ),
			'four digits'   => array( '#0f0f' ),
			'seven digits'  => array( '#00ff000' ),
			'not hex'       => array( '#00gg00' ),
			'css injection' => array( '#000;background:url(x)' ),
			'markup'        => array( '<script>' ),
			'number'        => array( 255 ),
			'null'          => array( null ),
			'array'         => array( array( '#000' ) ),
		);
	}

	/**
	 * Whole numbers are accepted at and inside the limits.
	 *
	 * @param mixed $raw      Raw value.
	 * @param int   $expected Normalised value.
	 */
	#[Test]
	#[DataProvider( 'valid_integers' )]
	public function it_accepts_whole_numbers_within_range( mixed $raw, int $expected ): void {
		self::assertSame( $expected, Setting::integer( 'width', 5, 1, 20 )->normalise( $raw ) );
	}

	/**
	 * Valid integer values for a 1–20 range.
	 *
	 * @return array<string, array{mixed, int}>
	 */
	public static function valid_integers(): array {
		return array(
			'lower limit'    => array( '1', 1 ),
			'upper limit'    => array( '20', 20 ),
			'inside'         => array( '7', 7 ),
			'native integer' => array( 12, 12 ),
			'spaces'         => array( ' 9 ', 9 ),
			'leading zero'   => array( '05', 5 ),
		);
	}

	/**
	 * Values outside the limits or not whole numbers are rejected.
	 *
	 * @param mixed $raw Raw value.
	 */
	#[Test]
	#[DataProvider( 'invalid_integers' )]
	public function it_rejects_values_that_are_not_whole_numbers_in_range( mixed $raw ): void {
		self::assertNull( Setting::integer( 'width', 5, 1, 20 )->normalise( $raw ) );
	}

	/**
	 * Invalid integer values for a 1–20 range.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function invalid_integers(): array {
		return array(
			'just below' => array( '0' ),
			'just above' => array( '21' ),
			'negative'   => array( '-5' ),
			'decimal'    => array( '5.5' ),
			'with unit'  => array( '12px' ),
			'empty'      => array( '' ),
			'words'      => array( 'five' ),
			'huge'       => array( '99999999999999999999' ),
			'float'      => array( 5.0 ),
			'boolean'    => array( true ),
			'null'       => array( null ),
		);
	}

	/**
	 * Choices are matched case-insensitively and normalised to lowercase.
	 */
	#[Test]
	public function it_accepts_listed_choices(): void {
		$setting = Setting::choice( 'distance-unit', 'km', array( 'km', 'mi' ) );

		self::assertSame( 'mi', $setting->normalise( 'mi' ) );
		self::assertSame( 'km', $setting->normalise( ' KM ' ) );
	}

	/**
	 * Unlisted choices are rejected.
	 *
	 * @param mixed $raw Raw value.
	 */
	#[Test]
	#[DataProvider( 'invalid_choices' )]
	public function it_rejects_unlisted_choices( mixed $raw ): void {
		self::assertNull( Setting::choice( 'distance-unit', 'km', array( 'km', 'mi' ) )->normalise( $raw ) );
	}

	/**
	 * Invalid choice values.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function invalid_choices(): array {
		return array(
			'unlisted' => array( 'miles' ),
			'empty'    => array( '' ),
			'partial'  => array( 'k' ),
			'markup'   => array( '<b>km</b>' ),
			'number'   => array( 1 ),
			'null'     => array( null ),
		);
	}

	/**
	 * Switches accept "yes"/"no" from shortcodes and booleans from stored settings.
	 *
	 * @param mixed $raw      Raw value.
	 * @param bool  $expected Normalised value.
	 */
	#[Test]
	#[DataProvider( 'valid_switches' )]
	public function it_accepts_switch_values( mixed $raw, bool $expected ): void {
		self::assertSame( $expected, Setting::switch( 'chart', true )->normalise( $raw ) );
	}

	/**
	 * Valid switch values.
	 *
	 * @return array<string, array{mixed, bool}>
	 */
	public static function valid_switches(): array {
		return array(
			'yes'          => array( 'yes', true ),
			'no'           => array( 'no', false ),
			'uppercase'    => array( 'NO', false ),
			'spaces'       => array( ' yes ', true ),
			'stored true'  => array( true, true ),
			'stored false' => array( false, false ),
		);
	}

	/**
	 * Anything else is rejected rather than guessed.
	 *
	 * @param mixed $raw Raw value.
	 */
	#[Test]
	#[DataProvider( 'invalid_switches' )]
	public function it_rejects_other_switch_values( mixed $raw ): void {
		self::assertNull( Setting::switch( 'chart', true )->normalise( $raw ) );
	}

	/**
	 * Invalid switch values.
	 *
	 * @return array<string, array{mixed}>
	 */
	public static function invalid_switches(): array {
		return array(
			'true word' => array( 'true' ),
			'one'       => array( '1' ),
			'on'        => array( 'on' ),
			'empty'     => array( '' ),
			'integer'   => array( 1 ),
			'null'      => array( null ),
		);
	}

	/**
	 * Each type describes its allowed values for editor messages.
	 */
	#[Test]
	public function it_describes_allowed_values(): void {
		self::assertSame( 'a colour such as #8b008b', Setting::colour( 'color', '#00ff00' )->allowed_values() );
		self::assertSame( 'a whole number from 1 to 20', Setting::integer( 'width', 5, 1, 20 )->allowed_values() );
		self::assertSame( 'one of: km, mi', Setting::choice( 'distance-unit', 'km', array( 'km', 'mi' ) )->allowed_values() );
		self::assertSame( 'yes or no', Setting::switch( 'chart', true )->allowed_values() );
	}

	/**
	 * Named constructors record key, type and default.
	 */
	#[Test]
	public function it_records_key_type_and_default(): void {
		$setting = Setting::integer( 'map-height', 400, 150, 1200 );

		self::assertSame( 'map-height', $setting->key );
		self::assertSame( Setting::TYPE_INTEGER, $setting->type );
		self::assertSame( 400, $setting->default_value );
		self::assertSame( 150, $setting->min );
		self::assertSame( 1200, $setting->max );
	}
}
