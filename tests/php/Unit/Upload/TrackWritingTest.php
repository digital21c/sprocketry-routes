<?php
/**
 * Tests for the GPX writer, the payload reader, name rules and distance.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Upload;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Gpx\Geo;
use Sprocketry\Routes\Gpx\GpxWriter;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\TrackData;
use Sprocketry\Routes\Upload\TrackPayloadReader;

/**
 * Verifies what the server accepts and writes (upload release criteria 12, 15, 18).
 */
#[CoversClass( GpxWriter::class )]
#[CoversClass( TrackPayloadReader::class )]
#[CoversClass( TrackData::class )]
#[CoversClass( NameRules::class )]
#[CoversClass( Geo::class )]
final class TrackWritingTest extends TestCase {

	private const FIXTURE = __DIR__ . '/../../../fixtures/writer';

	/**
	 * Two valid points about 100 m apart.
	 *
	 * @return array{array{string, string, string|null, string|null}, array{string, string, string|null, string|null}}
	 */
	private static function two_points(): array {
		return array(
			array( '22.0000000', '120.0000000', '10', '2026-04-23T00:00:00Z' ),
			array( '22.0009000', '120.0000000', null, null ),
		);
	}

	/**
	 * Reads the shared payload fixture.
	 *
	 * @return array<mixed>
	 */
	private static function payload(): array {
		$payload = json_decode( (string) file_get_contents( self::FIXTURE . '/payload.json' ), true );
		self::assertIsArray( $payload );

		return $payload;
	}

	/**
	 * The PHP writer produces exactly the shared expected file, like the browser's writer.
	 */
	#[Test]
	public function the_writer_matches_the_shared_fixture(): void {
		$payload = self::payload();
		$name    = self::at( $payload, 'trackName' );
		self::assertIsString( $name );

		$track = ( new TrackPayloadReader() )->read( $name, self::at( $payload, 'segments' ), self::at( $payload, 'waypoints' ) );

		self::assertInstanceOf( TrackData::class, $track );
		self::assertSame( 5, $track->point_count() );
		self::assertSame( (string) file_get_contents( self::FIXTURE . '/expected.gpx' ), ( new GpxWriter() )->write( $track ) );
	}

	/**
	 * Hostile names are written as escaped text (criterion 18).
	 */
	#[Test]
	public function names_are_escaped_as_text(): void {
		$xml = ( new GpxWriter() )->write(
			new TrackData( '</name><script>alert(1)</script>', array( self::two_points() ), array( array( '1', '2', '<b>&</b>' ) ) )
		);

		self::assertStringContainsString( '<name>&lt;/name&gt;&lt;script&gt;alert(1)&lt;/script&gt;</name>', $xml );
		self::assertStringContainsString( '<name>&lt;b&gt;&amp;&lt;/b&gt;</name>', $xml );
		self::assertStringNotContainsString( '<script>', $xml );
	}

	/**
	 * Every way the track data can be wrong is refused with a message (criterion 15).
	 *
	 * @param mixed            $segments  Segments field.
	 * @param mixed            $waypoints Waypoints field.
	 * @param non-empty-string $message   Expected start of the message.
	 */
	#[Test]
	#[DataProvider( 'bad_payloads' )]
	public function bad_track_data_is_refused( mixed $segments, mixed $waypoints, string $message ): void {
		$result = ( new TrackPayloadReader() )->read( '', $segments, $waypoints );

		self::assertIsString( $result );
		self::assertStringStartsWith( $message, $result );
	}

	/**
	 * Invalid payloads.
	 *
	 * @return array<string, array{mixed, mixed, non-empty-string}>
	 */
	public static function bad_payloads(): array {
		$ok = self::two_points();

		/**
		 * A list of points with one replaced.
		 *
		 * @param array<mixed> $point Replacement for the second point.
		 * @return list<array<mixed>>
		 */
		$with = static fn ( array $point ): array => array( $ok[0], $point );

		return array(
			'segments not a list'        => array( 'x', array(), 'The track has no segments' ),
			'no segments'                => array( array(), array(), 'The track has no segments, or more than 10,000.' ),
			'segments with keys'         => array( array( 'a' => $ok ), array(), 'The track has no segments' ),
			'empty segment'              => array( array( $ok, array() ), array(), 'Segment 2 is empty' ),
			'segment not a list'         => array( array( 'x' ), array(), 'Segment 1 is empty' ),
			'point not a list'           => array( array( array( $ok[0], 'x' ) ), array(), 'Point 2 has an invalid' ),
			'point too short'            => array( array( $with( array( '1', '2', null ) ) ), array(), 'Point 2' ),
			'latitude out of range'      => array( array( $with( array( '90.0000001', '0', null, null ) ) ), array(), 'Point 2' ),
			'longitude out of range'     => array( array( $with( array( '0', '-180.5', null, null ) ) ), array(), 'Point 2' ),
			'latitude as number'         => array( array( $with( array( 22.1, '120', null, null ) ) ), array(), 'Point 2' ),
			'exponent'                   => array( array( $with( array( '2.2e1', '120', null, null ) ) ), array(), 'Point 2' ),
			'elevation not a number'     => array( array( $with( array( '22', '120', 'high', null ) ) ), array(), 'Point 2' ),
			'elevation as number'        => array( array( $with( array( '22', '120', 12, null ) ) ), array(), 'Point 2' ),
			'time not ISO'               => array( array( $with( array( '22', '120', null, 'yesterday' ) ) ), array(), 'Point 2' ),
			'impossible date'            => array( array( $with( array( '22', '120', null, '2026-02-31T00:00:00Z' ) ) ), array(), 'Point 2' ),
			'month 13'                   => array( array( $with( array( '22', '120', null, '2026-13-01T00:00:00Z' ) ) ), array(), 'Point 2' ),
			'markup in time'             => array( array( $with( array( '22', '120', null, '<x>' ) ) ), array(), 'Point 2' ),
			// Security review SR-23 and SR-33: real offsets only, and nothing after the value.
			'offset over 14 hours'       => array( array( $with( array( '22', '120', null, '2026-04-23T00:00:00+15:00' ) ) ), array(), 'Point 2' ),
			'offset minutes over 59'     => array( array( $with( array( '22', '120', null, '2026-04-23T00:00:00+05:60' ) ) ), array(), 'Point 2' ),
			'line break after time'      => array( array( $with( array( '22', '120', null, "2026-04-23T00:00:00Z\n" ) ) ), array(), 'Point 2' ),
			'line break after number'    => array( array( $with( array( "22\n", '120', null, null ) ) ), array(), 'Point 2' ),
			'one point only'             => array( array( array( $ok[0] ) ), array(), 'The track needs at least two points' ),
			'no distance'                => array( array( array( $ok[0], $ok[0] ) ), array(), 'The track covers no distance' ),
			'waypoints not a list'       => array( array( $ok ), 'x', 'The waypoints are not a list, or there are more than 10,000.' ),
			'waypoint too short'         => array( array( $ok ), array( array( '1', '2' ) ), 'Waypoint 1 has' ),
			'waypoint not a list'        => array( array( $ok ), array( 'x' ), 'Waypoint 1 has' ),
			'waypoint out of range'      => array( array( $ok ), array( array( '0', '0', 'A' ), array( '91', '2', 'W' ) ), 'Waypoint 2 has' ),
			'waypoint name not text'     => array( array( $ok ), array( array( '1', '2', 5 ) ), 'Waypoint 1 has' ),
			'waypoint name with control' => array( array( $ok ), array( array( '1', '2', "a\tb" ) ), 'Waypoint 1 has' ),
		);
	}

	/**
	 * The point limit counts across segments.
	 */
	#[Test]
	public function more_points_than_allowed_are_refused(): void {
		$point    = array( '22', '120', null, null );
		$segments = array( array_fill( 0, TrackPayloadReader::MAX_POINTS, $point ), array( $point ) );

		self::assertSame( 'The track has more than 200,000 points.', ( new TrackPayloadReader() )->read( '', $segments, array() ) );
	}

	/**
	 * Values pass through unchanged, including high-precision coordinates and offsets.
	 */
	#[Test]
	public function valid_values_are_kept_exactly(): void {
		$points = array(
			array( '-0.000000123', '179.9999999', '-3.25', '2026-04-23T08:41:12.5+08:00' ),
			array( '0', '-180', null, '2026-04-23T00:41:30Z' ),
		);
		$track  = ( new TrackPayloadReader() )->read( 'Ride', array( $points ), array( array( '1', '2', '' ) ) );

		self::assertInstanceOf( TrackData::class, $track );
		self::assertSame( array( $points ), $track->segments );
		self::assertSame( array( array( '1', '2', '' ) ), $track->waypoints );
	}

	/**
	 * File names follow the agreed rules.
	 *
	 * @param string                $name    File name.
	 * @param non-empty-string|null $problem Expected start of the message, or null if allowed.
	 */
	#[Test]
	#[DataProvider( 'file_names' )]
	public function file_names_follow_the_rules( string $name, ?string $problem ): void {
		$message = NameRules::file_name_problem( $name );

		if ( null === $problem ) {
			self::assertNull( $message );
		} else {
			self::assertIsString( $message );
			self::assertStringStartsWith( $problem, $message );
		}
	}

	/**
	 * File names to check.
	 *
	 * @return array<string, array{string, non-empty-string|null}>
	 */
	public static function file_names(): array {
		return array(
			'ordinary'          => array( '2026-04-23_Kenting_Loop.gpx', null ),
			'accents and space' => array( 'Kenting (day 8) é.GPX', null ),
			'longest allowed'   => array( str_repeat( 'a', 196 ) . '.gpx', null ),
			'empty'             => array( '', 'Enter a file name' ),
			'too long'          => array( str_repeat( 'a', 197 ) . '.gpx', 'The file name must be at most' ),
			// Code review CR-20: filesystems allow 255 bytes, not 255 characters.
			'255 bytes'         => array( str_repeat( 'é', 125 ) . 'a.gpx', null ),
			'256 bytes'         => array( str_repeat( 'é', 126 ) . '.gpx', 'The file name is too long for the server' ),
			'invalid UTF-8'     => array( "\xff.gpx", 'The file name must be at most' ),
			'wrong extension'   => array( 'ride.txt', 'The file name must start' ),
			'path traversal'    => array( '../ride.gpx', 'The file name must start' ),
			'folder'            => array( 'a/ride.gpx', 'The file name must start' ),
			'hidden'            => array( '.ride.gpx', 'The file name must start' ),
			'NUL byte'          => array( "ride\0.gpx", 'The file name must start' ),
			'script part'       => array( 'ride.php.gpx', 'The file name must not contain a script' ),
			'script part upper' => array( 'ride.PHAR.gpx', 'The file name must not contain a script' ),
			// Security review SR-33: "$" alone would allow a final line break.
			'line break at end' => array( "ride.gpx\n", 'The file name must start' ),
		);
	}

	/**
	 * Track names: empty and markup allowed, long or control characters refused.
	 */
	#[Test]
	public function track_names_follow_the_rules(): void {
		self::assertNull( NameRules::track_name_problem( '' ) );
		self::assertNull( NameRules::track_name_problem( 'Kenting <Loop> & "friends"' ) );
		self::assertStringStartsWith( 'The track name must be at most', (string) NameRules::track_name_problem( str_repeat( 'x', 201 ) ) );
		self::assertStringStartsWith( 'The track name must be at most', (string) NameRules::track_name_problem( "\xff" ) );
		self::assertStringStartsWith( 'The track name must not contain', (string) NameRules::track_name_problem( "a\nb" ) );
	}

	/**
	 * The minimal shortcode uses the category name, or the slug if the name would break it.
	 */
	#[Test]
	public function the_minimal_shortcode_names_only_category_and_file(): void {
		// Two categories called "Day trips" under different parents: WordPress finds day-trips by name.
		Functions\when( 'get_term_by' )->alias(
			static fn ( string $field, string $value ): \WP_Term|false => match ( $value ) {
				'GPX Cycling Taiwan' => new \WP_Term(
					(object) array(
						'slug' => 'gpx-cycling-taiwan',
						'name' => 'GPX Cycling Taiwan',
					)
				),
				'Day trips' => new \WP_Term(
					(object) array(
						'slug' => 'day-trips',
						'name' => 'Day trips',
					)
				),
				default => false,
			}
		);

		self::assertSame( '[gpx-view category="GPX Cycling Taiwan" gpx-file="a.gpx"]', NameRules::minimal_shortcode( 'GPX Cycling Taiwan', 'gpx-cycling-taiwan', 'a.gpx' ) );
		self::assertSame( '[gpx-view category="say-hi" gpx-file="a.gpx"]', NameRules::minimal_shortcode( 'Say "hi"', 'say-hi', 'a.gpx' ) );
		// The Trip overview's shortcode names only the category (trip overview criterion 12).
		self::assertSame( '[gpx-view category="GPX Cycling Taiwan"]', NameRules::overview_shortcode( 'GPX Cycling Taiwan', 'gpx-cycling-taiwan' ) );
		self::assertSame( '[gpx-view category="say-hi"]', NameRules::overview_shortcode( 'Say [hi]', 'say-hi' ) );
		// SR-06: a name that leads to another category, or that WordPress would read differently, is written as the slug.
		self::assertSame( '[gpx-view category="Day trips" gpx-file="a.gpx"]', NameRules::minimal_shortcode( 'Day trips', 'day-trips', 'a.gpx' ) );
		self::assertSame( '[gpx-view category="day-trips-2" gpx-file="a.gpx"]', NameRules::minimal_shortcode( 'Day trips', 'day-trips-2', 'a.gpx' ) );
		self::assertSame( '[gpx-view category="back-slash"]', NameRules::overview_shortcode( 'Back\\slash', 'back-slash' ) );
		self::assertSame( '[gpx-view category="gone"]', NameRules::overview_shortcode( 'Gone', 'gone' ) );
	}

	/**
	 * Distance matches the browser's haversine values.
	 */
	#[Test]
	public function distance_matches_the_browser(): void {
		self::assertEqualsWithDelta( M_PI / 180 * Geo::EARTH_RADIUS_M, Geo::distance( 0, 0, 1, 0 ), 1e-6 );
		self::assertEqualsWithDelta( M_PI * Geo::EARTH_RADIUS_M, Geo::distance( 0, 0, 0, 180 ), 1e-3 );
		self::assertSame( 0.0, Geo::distance( 22, 120, 22, 120 ) );
	}
}
