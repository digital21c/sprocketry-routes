<?php
/**
 * Tests for storing files, the upload service and the REST endpoint.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Upload;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Gpx\Geo;
use Sprocketry\Routes\Gpx\GpxWriter;
use Sprocketry\Routes\Rest\RequestMethod;
use Sprocketry\Routes\Rest\UploadController;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\SaveOutcome;
use Sprocketry\Routes\Upload\TrackData;
use Sprocketry\Routes\Upload\TrackPayloadReader;
use Sprocketry\Routes\Upload\TrackStore;
use Sprocketry\Routes\Upload\UploadResult;
use Sprocketry\Routes\Upload\UploadService;
use Sprocketry\Routes\Gpx\Library;

/**
 * Builds a real library folder in the system temp directory (upload release
 * criteria 2, 12, 14–17).
 */
#[CoversClass( TrackStore::class )]
#[CoversClass( SaveOutcome::class )]
#[CoversClass( UploadService::class )]
#[CoversClass( UploadResult::class )]
#[CoversClass( UploadController::class )]
#[UsesClass( RequestMethod::class )]
#[UsesClass( TrackPayloadReader::class )]
#[UsesClass( TrackData::class )]
#[UsesClass( GpxWriter::class )]
#[UsesClass( NameRules::class )]
#[UsesClass( Geo::class )]
#[UsesClass( Format::class )]
#[UsesClass( Library::class )]
final class SavingTest extends TestCase {

	/**
	 * Temporary uploads/gpx folder.
	 *
	 * @var string
	 */
	private string $base = '';

	/**
	 * Creates the library folder and stubs WordPress functions.
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->base = sys_get_temp_dir() . '/spr-routes-save-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base, 0777, true );

		Functions\when( 'wp_mkdir_p' )->alias( static fn ( string $dir ): bool => is_dir( $dir ) || mkdir( $dir, 0777, true ) );
		Functions\when( 'wp_delete_file' )->alias( static fn ( string $file ): bool => unlink( $file ) );
		Functions\when( 'size_format' )->alias( static fn ( int $bytes ): string => $bytes . ' B' );
		Functions\when( 'get_option' )->justReturn( false );
		Functions\when( 'wp_date' )->alias( static fn ( string $format, int $time ): string => 'date ' . $time );
		Functions\when( 'get_term_by' )->alias(
			static fn ( string $field, string $value ): \WP_Term|false => in_array( $value, array( 'e2e-uploads', 'E2E Uploads' ), true )
				? new \WP_Term(
					(object) array(
						'slug' => 'e2e-uploads',
						'name' => 'E2E Uploads',
					)
				)
				: false
		);
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		self::remove( $this->base );
		parent::tearDown();
	}

	/**
	 * Deletes a folder tree.
	 *
	 * @param string $path Folder or file.
	 */
	private static function remove( string $path ): void {
		if ( is_link( $path ) || is_file( $path ) ) {
			unlink( $path );
			return;
		}

		if ( is_dir( $path ) ) {
			foreach ( (array) scandir( $path ) as $entry ) {
				if ( is_string( $entry ) && '.' !== $entry && '..' !== $entry ) {
					self::remove( $path . '/' . $entry );
				}
			}
			rmdir( $path );
		}
	}

	/**
	 * Files in a folder, ignoring . and ..
	 *
	 * @param string $folder Folder.
	 * @return list<string>
	 */
	private static function files( string $folder ): array {
		$entries = scandir( $folder );
		self::assertIsArray( $entries );

		return array_values( array_diff( $entries, array( '.', '..' ) ) );
	}

	/**
	 * A valid request body.
	 *
	 * @param array<string, mixed> $overrides Field overrides.
	 * @return array<string, mixed>
	 */
	private static function request( array $overrides = array() ): array {
		return $overrides + array(
			'category'         => 'e2e-uploads',
			'fileName'         => 'ride.gpx',
			'trackName'        => 'Ride <1>',
			'replace'          => false,
			'removeTimestamps' => false,
			'segments'         => array(
				array(
					array( '22.0000000', '120.0000000', '10', '2026-04-23T00:00:00Z' ),
					array( '22.0009000', '120.0000000', '12', '2026-04-23T00:00:30Z' ),
				),
			),
			'waypoints'        => array( array( '22', '120', 'Start' ) ),
		);
	}

	/**
	 * The service under test, writing into the temporary folder.
	 *
	 * @return UploadService
	 */
	private function service(): UploadService {
		return new UploadService( new TrackPayloadReader(), new GpxWriter(), new TrackStore( $this->base ) );
	}

	/**
	 * A save whose rebuilt file would be over the size maps can show is
	 * refused, with a message naming the limit, and nothing is written
	 * (security review SR-28).
	 */
	#[Test]
	public function a_file_too_large_for_maps_is_not_saved(): void {
		Functions\when( 'number_format_i18n' )->alias( static fn ( float $number, int $decimals = 0 ): string => number_format( $number, $decimals ) );
		$service = fn ( int $limit ): UploadService => new UploadService( new TrackPayloadReader(), new GpxWriter(), new TrackStore( $this->base ), $limit );

		self::assertSame( 201, $this->service()->handle( self::request( array( 'fileName' => 'fits.gpx' ) ) )->status );
		$size    = (int) filesize( $this->base . '/e2e-uploads/fits.gpx' );
		$refused = $service( $size - 1 )->handle( self::request() );

		self::assertSame( 400, $refused->status );
		self::assertSame(
			'The saved file would be 0.0 MB, which is over the 0 MB that maps can show, so nothing was saved. Choose a larger lateral tolerance to keep fewer points, and try again.',
			$refused->data['message'] ?? null
		);
		self::assertSame( array( 'fits.gpx' ), self::files( $this->base . '/e2e-uploads' ) );
		self::assertSame( 201, $service( $size )->handle( self::request() )->status );
	}

	/**
	 * A valid request saves a clean GPX 1.1 file and returns the minimal shortcode (criteria 12, 17).
	 */
	#[Test]
	public function a_valid_request_saves_the_file(): void {
		$result = $this->service()->handle( self::request() );
		$path   = $this->base . '/e2e-uploads/ride.gpx';

		self::assertSame( 201, $result->status );
		self::assertSame(
			array(
				'category'  => 'e2e-uploads',
				'fileName'  => 'ride.gpx',
				'bytes'     => (int) filesize( $path ),
				'points'    => 2,
				'shortcode' => '[gpx-view category="E2E Uploads" gpx-file="ride.gpx"]',
			),
			$result->data
		);
		self::assertStringContainsString( '<name>Ride &lt;1&gt;</name>', (string) file_get_contents( $path ) );
		self::assertSame( array( 'ride.gpx' ), self::files( $this->base . '/e2e-uploads' ), 'No temporary file is left behind.' );
	}

	/**
	 * With timestamps removed, the saved file contains no time, and every
	 * position and elevation is unchanged (timestamp removal criteria 2, 10).
	 */
	#[Test]
	public function a_file_saved_without_timestamps_contains_no_time(): void {
		$result = $this->service()->handle(
			self::request(
				array(
					'removeTimestamps' => true,
					'segments'         => array(
						array(
							array( '22.0000000', '120.0000000', '10', null ),
							array( '22.0009000', '120.0000000', '12', null ),
						),
					),
				)
			)
		);
		$xml    = (string) file_get_contents( $this->base . '/e2e-uploads/ride.gpx' );

		self::assertSame( 201, $result->status );
		self::assertStringNotContainsString( '<time>', $xml );
		self::assertStringContainsString( '<trkpt lat="22.0009000" lon="120.0000000"><ele>12</ele></trkpt>', $xml );
	}

	/**
	 * The store refuses to save a file that should have no times but does,
	 * and leaves nothing behind (timestamp removal criterion 10).
	 */
	#[Test]
	public function the_store_verifies_that_no_time_was_written(): void {
		$store = new TrackStore( $this->base );
		$xml   = ( new GpxWriter() )->write(
			new TrackData( 'Ride', array( array( array( '22', '120', '10', '2026-04-23T00:00:00Z' ), array( '22.001', '120', '12', null ) ) ), array() )
		);

		self::assertSame( SaveOutcome::FAILED, $store->save( 'e2e-uploads', 'ride.gpx', $xml, 2, false, true )->status );
		self::assertSame( array(), self::files( $this->base . '/e2e-uploads' ) );
		self::assertSame( SaveOutcome::SAVED, $store->save( 'e2e-uploads', 'ride.gpx', $xml, 2, false, false )->status );
	}

	/**
	 * Every invalid field is refused, and nothing is written (criteria 15, 16;
	 * timestamp removal criteria 8 and 9: the rows "timestamp choice …" and
	 * "timestamps left in").
	 *
	 * @param array<string, mixed> $overrides Field overrides.
	 * @param non-empty-string     $message   Expected start of the message.
	 */
	#[Test]
	#[DataProvider( 'invalid_requests' )]
	public function invalid_requests_write_nothing( array $overrides, string $message ): void {
		$result = $this->service()->handle( self::request( $overrides ) );

		self::assertSame( 400, $result->status );
		self::assertSame( 'invalid', $result->data['code'] ?? null );
		$text = self::at( $result->data, 'message' );
		self::assertIsString( $text );
		self::assertStringStartsWith( $message, $text );
		self::assertSame( array(), self::files( $this->base ) );
	}

	/**
	 * Invalid request fields.
	 *
	 * @return array<string, array{array<string, mixed>, non-empty-string}>
	 */
	public static function invalid_requests(): array {
		return array(
			'category not text'        => array( array( 'category' => 5 ), 'The request is missing' ),
			'replace not a boolean'    => array( array( 'replace' => 'yes' ), 'The request is missing' ),
			'timestamp choice missing' => array( array( 'removeTimestamps' => null ), 'The request is missing a category, file name, track name, replace choice or timestamp choice.' ),
			'timestamp choice as text' => array( array( 'removeTimestamps' => 'yes' ), 'The request is missing' ),
			'timestamps left in'       => array( array( 'removeTimestamps' => true ), 'Removing timestamps was chosen, but the track still contains them. Nothing was saved.' ),
			'unknown category'         => array( array( 'category' => 'atlantis' ), 'Choose an existing category' ),
			'odd category slug'        => array( array( 'category' => '../e2e-uploads' ), 'Choose an existing category' ),
			'path traversal'           => array( array( 'fileName' => '../ride.gpx' ), 'The file name must start' ),
			'script part'              => array( array( 'fileName' => 'ride.php.gpx' ), 'The file name must not contain' ),
			'control in track name'    => array( array( 'trackName' => "a\tb" ), 'The track name must not' ),
			'bad points'               => array( array( 'segments' => array( array( array( '99', '0', null, null ) ) ) ), 'Point 1' ),
		);
	}

	/**
	 * An existing file is replaced only with confirmation (criterion 14).
	 */
	#[Test]
	public function an_existing_file_is_replaced_only_with_confirmation(): void {
		$service = $this->service();
		$service->handle( self::request() );
		$path     = $this->base . '/e2e-uploads/ride.gpx';
		$original = (string) file_get_contents( $path );

		$refused = $service->handle( self::request( array( 'trackName' => 'Second' ) ) );

		self::assertSame( 409, $refused->status );
		self::assertSame( 'exists', $refused->data['code'] ?? null );
		self::assertSame( $original, (string) file_get_contents( $path ) );
		// The upload page offers the replace confirmation from these (code review CR-26).
		self::assertSame( strlen( $original ) . ' B', $refused->data['size'] ?? null );
		self::assertSame( 'date ' . filemtime( $path ), $refused->data['modified'] ?? null );

		$replaced = $service->handle(
			self::request(
				array(
					'trackName' => 'Second',
					'replace'   => true,
				)
			)
		);

		self::assertSame( 201, $replaced->status );
		self::assertStringContainsString( '<name>Second</name>', (string) file_get_contents( $path ) );
		self::assertSame( array( 'ride.gpx' ), self::files( $this->base . '/e2e-uploads' ) );
	}

	/**
	 * The store reports existing files with size and time.
	 */
	#[Test]
	public function the_store_describes_existing_files(): void {
		$store = new TrackStore( $this->base );

		self::assertNull( $store->existing( 'e2e-uploads', 'ride.gpx' ) );

		$this->service()->handle( self::request() );
		$existing = $store->existing( 'e2e-uploads', 'ride.gpx' );

		self::assertIsArray( $existing );
		self::assertGreaterThan( 0, $existing['bytes'] );
		self::assertGreaterThan( 0, $existing['modified'] );
	}

	/**
	 * Whether a name is taken comes from a fresh listing of its folder, so a
	 * stale file status can't refuse a free name; a broken link still
	 * counts, so it is never replaced either.
	 */
	#[Test]
	public function a_name_is_taken_only_if_its_folder_lists_it(): void {
		mkdir( $this->base . '/names' );
		file_put_contents( $this->base . '/names/ride.gpx', 'x' );
		symlink( $this->base . '/names/missing.gpx', $this->base . '/names/link.gpx' );

		self::assertTrue( TrackStore::name_taken( $this->base . '/names/ride.gpx' ) );
		self::assertTrue( TrackStore::name_taken( $this->base . '/names/link.gpx' ) );
		self::assertFalse( TrackStore::name_taken( $this->base . '/names/Ride.gpx' ) );
		self::assertFalse( TrackStore::name_taken( $this->base . '/names/other.gpx' ) );
		self::assertFalse( TrackStore::name_taken( $this->base . '/nowhere/ride.gpx' ) );

		unlink( $this->base . '/names/link.gpx' );
	}

	/**
	 * Without confirmation, a file that appears between the check and the
	 * save is never replaced (code review CR-17).
	 */
	#[Test]
	public function an_unconfirmed_publish_never_replaces_a_file(): void {
		mkdir( $this->base . '/race' );
		$target    = $this->base . '/race/ride.gpx';
		$temporary = $this->base . '/race/.tmp';
		file_put_contents( $target, 'saved a moment ago' );
		file_put_contents( $temporary, 'new' );

		self::assertSame( SaveOutcome::EXISTS, TrackStore::publish( $temporary, $target, false ) );
		self::assertSame( 'saved a moment ago', file_get_contents( $target ) );

		self::assertSame( SaveOutcome::SAVED, TrackStore::publish( $temporary, $target, true ) );
		self::assertSame( 'new', file_get_contents( $target ) );
		self::assertFileDoesNotExist( $temporary );

		file_put_contents( $temporary, 'another' );
		self::assertSame( SaveOutcome::SAVED, TrackStore::publish( $temporary, $this->base . '/race/new.gpx', false ) );
		self::assertSame( 'another', file_get_contents( $this->base . '/race/new.gpx' ) );
		self::assertFileDoesNotExist( $temporary );
	}

	/**
	 * Temporary files left by a save that crashed are cleared by the next
	 * save into that folder once they are an hour old (code review CR-18).
	 */
	#[Test]
	public function stale_temporary_files_are_cleared(): void {
		mkdir( $this->base . '/e2e-uploads' );
		$stale  = $this->base . '/e2e-uploads/.sprocketry-routes-0123456789abcdef.tmp';
		$recent = $this->base . '/e2e-uploads/.sprocketry-routes-fedcba9876543210.tmp';
		$other  = $this->base . '/e2e-uploads/.other.tmp';
		foreach ( array( $stale, $recent, $other ) as $file ) {
			file_put_contents( $file, 'x' );
		}
		touch( $stale, time() - 7200 );
		touch( $other, time() - 7200 );

		$this->service()->handle( self::request() );

		self::assertFileDoesNotExist( $stale );
		self::assertFileExists( $recent, 'A save in progress may own it.' );
		self::assertFileExists( $other, 'Only the plugin\'s own temporary files are touched.' );
	}

	/**
	 * A failed verification leaves nothing behind (criterion 16).
	 */
	#[Test]
	public function a_failed_verification_leaves_nothing_behind(): void {
		$store   = new TrackStore( $this->base );
		$outcome = $store->save( 'e2e-uploads', 'ride.gpx', "<gpx><trk><trkseg><trkpt lat=\"1\" lon=\"1\"/></trkseg></trk></gpx>\n", 2, false );

		self::assertSame( SaveOutcome::FAILED, $outcome->status );
		self::assertSame( array(), self::files( $this->base . '/e2e-uploads' ) );
	}

	/**
	 * Malformed text and a DOCTYPE fail verification.
	 */
	#[Test]
	public function malformed_or_doctype_text_fails_verification(): void {
		$store = new TrackStore( $this->base );

		self::assertSame( SaveOutcome::FAILED, $store->save( 'e2e-uploads', 'a.gpx', '<gpx>', 0, false )->status );
		self::assertSame( SaveOutcome::FAILED, $store->save( 'e2e-uploads', 'b.gpx', "<!DOCTYPE gpx><gpx/>\n", 0, false )->status );
		self::assertSame( array(), self::files( $this->base . '/e2e-uploads' ) );
	}

	/**
	 * A category folder that links outside the library is refused.
	 */
	#[Test]
	public function a_folder_leading_outside_the_library_is_refused(): void {
		$outside = $this->base . '-outside';
		mkdir( $outside );
		symlink( $outside, $this->base . '/escape' );

		$outcome = ( new TrackStore( $this->base ) )->save( 'escape', 'a.gpx', "<gpx/>\n", 0, false );

		self::assertSame( SaveOutcome::FAILED, $outcome->status );
		self::assertSame( array(), self::files( $outside ) );
		self::remove( $outside );
	}

	/**
	 * A folder that cannot be created, or a missing library, is a failure.
	 */
	#[Test]
	public function an_unusable_library_is_a_failure(): void {
		Functions\when( 'wp_mkdir_p' )->justReturn( false );
		self::assertSame( SaveOutcome::FAILED, ( new TrackStore( $this->base ) )->save( 'new', 'a.gpx', "<gpx/>\n", 0, false )->status );

		Functions\when( 'wp_mkdir_p' )->justReturn( true );
		self::assertSame( SaveOutcome::FAILED, ( new TrackStore( $this->base . '/missing' ) )->save( 'new', 'a.gpx', "<gpx/>\n", 0, false )->status );
	}

	/**
	 * A storage failure gets a generic message only.
	 */
	#[Test]
	public function a_storage_failure_reveals_nothing(): void {
		Functions\when( 'wp_mkdir_p' )->justReturn( false );

		$result = $this->service()->handle( self::request() );

		self::assertSame( 500, $result->status );
		self::assertSame(
			array(
				'code'    => 'not-saved',
				'message' => 'The file could not be saved. Nothing was changed.',
			),
			$result->data
		);
	}

	/**
	 * The site store uses WordPress's uploads folder.
	 */
	#[Test]
	public function the_site_store_uses_the_uploads_folder(): void {
		Functions\expect( 'wp_upload_dir' )->once()->andReturn( array( 'basedir' => $this->base . '/up/' ) );
		mkdir( $this->base . '/up/gpx/e2e-uploads', 0777, true );
		file_put_contents( $this->base . '/up/gpx/e2e-uploads/x.gpx', 'x' );

		self::assertSame( 1, TrackStore::for_site()->existing( 'e2e-uploads', 'x.gpx' )['bytes'] ?? null );
	}

	/**
	 * The endpoint is POST only, needs edit_others_posts and checks permission in its own callback (criterion 2).
	 */
	#[Test]
	public function the_endpoint_registers_post_only_with_a_permission_check(): void {
		$controller = new UploadController( fn (): UploadService => $this->service() );

		Functions\expect( 'register_rest_route' )
			->once()
			->with(
				'sprocketry-routes/v1',
				'/tracks',
				array(
					'methods'             => 'POST',
					'callback'            => array( $controller, 'handle' ),
					'permission_callback' => array( $controller, 'permitted' ),
				)
			);
		Functions\expect( 'current_user_can' )->twice()->with( 'edit_others_posts' )->andReturn( true, false );

		$controller->register_routes();

		$_SERVER['REQUEST_METHOD'] = 'POST';
		self::assertTrue( $controller->permitted() );
		self::assertFalse( $controller->permitted() );

		// A GET that WordPress routes here with ?_method=POST is refused before the capability check (SR-14).
		foreach ( array( 'GET', 'HEAD', 'PUT' ) as $method ) {
			$_SERVER['REQUEST_METHOD'] = $method;
			self::assertFalse( $controller->permitted(), $method );
		}

		unset( $_SERVER['REQUEST_METHOD'] );
		self::assertFalse( $controller->permitted(), 'No method.' );
	}

	/**
	 * The endpoint saves valid JSON and refuses invalid or oversized bodies (criterion 2).
	 */
	#[Test]
	public function the_endpoint_handles_bodies(): void {
		Functions\when( 'wp_raise_memory_limit' )->justReturn( '256M' );
		$controller = new UploadController( fn (): UploadService => $this->service() );

		$valid = new \WP_REST_Request();
		$valid->set_body( (string) json_encode( self::request() ) );
		self::assertSame( 201, $controller->handle( $valid )->get_status() );

		$broken = new \WP_REST_Request();
		$broken->set_body( '{not json' );
		self::assertSame( 400, $controller->handle( $broken )->get_status() );

		// A JSON body is not decoded a second time: WordPress's copy is used (SR-26).
		$json = new \WP_REST_Request();
		$json->set_body( (string) json_encode( self::request( array( 'fileName' => 'decoded.gpx' ) ) ) );
		$json->set_header( 'Content-Type', 'application/json' );
		self::assertSame( 201, $controller->handle( $json )->get_status() );

		$scalar = new \WP_REST_Request();
		$scalar->set_body( '5' );
		$scalar->set_header( 'Content-Type', 'application/json' );
		self::assertSame( 400, $controller->handle( $scalar )->get_status() );

		// PHP drops a body over its post_max_size, leaving only the declared length (SR-27).
		$dropped = new \WP_REST_Request();
		$dropped->set_header( 'Content-Type', 'application/json' );
		$dropped->set_header( 'Content-Length', '9000000' );
		$response = $controller->handle( $dropped );
		self::assertSame( 413, $response->get_status() );
		self::assertSame( 'The upload is too large.', ( (array) $response->get_data() )['message'] ?? null );

		$empty = new \WP_REST_Request();
		$empty->set_header( 'Content-Length', '0' );
		self::assertSame( 400, $controller->handle( $empty )->get_status() );

		$huge = new \WP_REST_Request();
		$huge->set_body( str_repeat( ' ', UploadController::MAX_BODY_BYTES + 1 ) );
		$response = $controller->handle( $huge );
		self::assertSame( 413, $response->get_status() );
		self::assertSame( array( 'decoded.gpx', 'ride.gpx' ), self::files( $this->base . '/e2e-uploads' ) );
	}

	/**
	 * A save gets the memory limit WordPress gives admin pages, which REST
	 * requests don't get by themselves (security review SR-26).
	 */
	#[Test]
	public function a_save_raises_the_memory_limit(): void {
		Functions\expect( 'wp_raise_memory_limit' )->once()->with( 'admin' );

		$request = new \WP_REST_Request();
		$request->set_body( (string) json_encode( self::request() ) );

		self::assertSame( 201, ( new UploadController( fn (): UploadService => $this->service() ) )->handle( $request )->get_status() );
	}
}
