<?php
/**
 * Tests for the file management REST endpoint (criteria 12 and 13).
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Files;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Files\ActionLock;
use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Files\FileOutcome;
use Sprocketry\Routes\Files\FileUsage;
use Sprocketry\Routes\Files\PostUpdater;
use Sprocketry\Routes\Files\ShortcodeRewriter;
use Sprocketry\Routes\Files\UnfinishedAction;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Rest\RequestMethod;
use Sprocketry\Routes\Rest\FilesController;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\SaveOutcome;
use Sprocketry\Routes\Upload\TrackStore;

/**
 * POST only, editors only, every field checked, results remembered.
 */
#[CoversClass( FilesController::class )]
#[UsesClass( RequestMethod::class )]
#[UsesClass( ActionLock::class )]
#[UsesClass( FileManager::class )]
#[UsesClass( FileOutcome::class )]
#[UsesClass( FileUsage::class )]
#[UsesClass( PostUpdater::class )]
#[UsesClass( ShortcodeRewriter::class )]
#[UsesClass( UnfinishedAction::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Library::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Inspection::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
#[UsesClass( NameRules::class )]
#[UsesClass( SaveOutcome::class )]
#[UsesClass( TrackStore::class )]
final class FilesControllerTest extends FilesTestCase {

	/**
	 * Transients the controller stored.
	 *
	 * @var array<string, mixed>
	 */
	private array $transients = array();

	/**
	 * Stubs the transients and edit links.
	 */
	protected function setUp(): void {
		parent::setUp();

		Functions\when( 'set_transient' )->alias(
			function ( string $name, mixed $value ): bool {
				$this->transients[ $name ] = $value;
				return true;
			}
		);
		Functions\when( 'get_transient' )->alias( fn ( string $name ): mixed => $this->transients[ $name ] ?? false );
		Functions\when( 'delete_transient' )->alias(
			function ( string $name ): bool {
				unset( $this->transients[ $name ] );
				return true;
			}
		);
		Functions\when( 'get_current_user_id' )->justReturn( 7 );
		Functions\when( 'get_edit_post_link' )->alias( static fn ( int $id ): string => 'https://example.test/wp-admin/post.php?post=' . $id . '&action=edit' );
	}

	/**
	 * The controller under test, over the test library; posts can't be saved.
	 *
	 * @return FilesController
	 */
	private function controller(): FilesController {
		return new FilesController(
			function (): FileManager {
				$inspector = $this->inspector();

				return new FileManager(
					$this->base,
					$this->library(),
					$inspector,
					new FileUsage( $this->post_source(), $inspector ),
					new PostUpdater( static fn (): bool => false, static fn (): ?string => null, static fn (): ?string => null ),
					$this->post_source(),
					static fn (): bool => true
				);
			}
		);
	}

	/**
	 * Sends a body.
	 *
	 * @param string $body Request body.
	 * @return \WP_REST_Response
	 */
	private function send( string $body ): \WP_REST_Response {
		$request = new \WP_REST_Request();
		$request->set_body( $body );

		return $this->controller()->handle( $request );
	}

	/**
	 * The stamp of a file in the test library.
	 *
	 * @param string $slug Category slug.
	 * @param string $name File name.
	 * @return string
	 */
	private function stamp( string $slug, string $name ): string {
		foreach ( $this->library()->files_in( $slug ) as $file ) {
			if ( $file->file_name === $name ) {
				return FileManager::stamp( $file );
			}
		}

		return '';
	}

	/**
	 * Only POST is registered, with a real permission check (criterion 13).
	 */
	#[Test]
	public function the_route_is_post_only_for_editors(): void {
		$controller = $this->controller();

		Functions\expect( 'register_rest_route' )
			->once()
			->with(
				'sprocketry-routes/v1',
				'/files',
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
	 * Malformed, incomplete or oversized requests are refused and change nothing (criterion 13).
	 *
	 * @param string $body   Request body.
	 * @param int    $status Expected HTTP status.
	 */
	#[Test]
	#[DataProvider( 'bad_bodies' )]
	public function bad_requests_change_nothing( string $body, int $status ): void {
		$response = $this->send( $body );

		self::assertSame( $status, $response->get_status() );
		self::assertFileExists( $this->base . '/taiwan/spare.gpx' );
		self::assertSame( array(), $this->transients );
	}

	/**
	 * Bodies to refuse.
	 *
	 * @return array<string, array{string, int}>
	 */
	public static function bad_bodies(): array {
		return array(
			'not JSON'       => array( 'nope', 400 ),
			'not an object'  => array( '"delete"', 400 ),
			'no action'      => array( '{"category":"taiwan","file":"spare.gpx","stamp":"1-1"}', 400 ),
			'unknown action' => array( '{"action":"copy","category":"taiwan","file":"spare.gpx","stamp":"1-1"}', 400 ),
			'missing field'  => array( '{"action":"delete","category":"taiwan","file":"spare.gpx"}', 400 ),
			'field not text' => array( '{"action":"delete","category":"taiwan","file":["spare.gpx"],"stamp":"1-1"}', 400 ),
			'field too long' => array( '{"action":"delete","category":"taiwan","file":"' . str_repeat( 'a', 1001 ) . '","stamp":"1-1"}', 400 ),
			'oversized'      => array( '{"action":"delete","pad":"' . str_repeat( 'x', FilesController::MAX_BODY_BYTES ) . '"}', 413 ),
		);
	}

	/**
	 * Path traversal through any field is refused and changes nothing, even
	 * with the target file's real stamp (SR-10: the old case sent a wrong
	 * stamp, so it could not fail).
	 *
	 * @param array<string, string> $fields Request fields; "{stamp}" is replaced with tokyo.gpx's real stamp.
	 */
	#[Test]
	#[DataProvider( 'traversals' )]
	public function path_traversal_changes_nothing( array $fields ): void {
		$stamp  = $this->stamp( 'japan', 'tokyo.gpx' );
		$before = $this->tree();

		$response = $this->send( (string) wp_json_encode( array_map( static fn ( string $value ): string => str_replace( '{stamp}', $stamp, $value ), $fields ) ) );

		self::assertGreaterThanOrEqual( 400, $response->get_status() );
		self::assertSame( $before, $this->tree() );
		self::assertSame( array(), $this->transients );
	}

	/**
	 * Traversal attempts through each field.
	 *
	 * @return array<string, array{array<string, string>}>
	 */
	public static function traversals(): array {
		$base = array(
			'category' => 'taiwan',
			'file'     => '../japan/tokyo.gpx',
			'stamp'    => '{stamp}',
		);

		return array(
			'delete, file'          => array( array( 'action' => 'delete' ) + $base ),
			'delete, category'      => array(
				array(
					'action'   => 'delete',
					'category' => 'taiwan/../japan',
					'file'     => 'tokyo.gpx',
				) + $base,
			),
			'rename, file'          => array(
				array(
					'action' => 'rename',
					'name'   => 'moved.gpx',
				) + $base,
			),
			'rename, name'          => array(
				array(
					'action'   => 'rename',
					'category' => 'japan',
					'file'     => 'tokyo.gpx',
					'name'     => '../taiwan/tokyo.gpx',
				) + $base,
			),
			'move, target'          => array(
				array(
					'action'   => 'move',
					'category' => 'japan',
					'file'     => 'tokyo.gpx',
					'target'   => '../outside',
				) + $base,
			),
			'restore, deleted file' => array(
				array(
					'action'   => 'restore',
					'category' => 'japan',
					'id'       => '../../japan/tokyo',
				),
			),
			'purge, category'       => array(
				array(
					'action'   => 'purge',
					'category' => '..',
					'id'       => '0123456789abcdef',
				),
			),
		);
	}

	/**
	 * Every file in the library, with its contents (every category the
	 * tests use lies inside it).
	 *
	 * @return array<string, string>
	 */
	private function tree(): array {
		$files = array();
		$items = new \RecursiveIteratorIterator( new \RecursiveDirectoryIterator( $this->base, \FilesystemIterator::SKIP_DOTS ) );

		foreach ( $items as $item ) {
			self::assertInstanceOf( \SplFileInfo::class, $item );
			$files[ $item->getPathname() ] = (string) file_get_contents( $item->getPathname() );
		}

		ksort( $files );
		return $files;
	}

	/**
	 * While another action holds the lock, an action is refused and changes
	 * nothing; each action gives the lock back, even when it fails (SR-21).
	 */
	#[Test]
	public function one_action_runs_at_a_time(): void {
		$body = (string) wp_json_encode(
			array(
				'action'   => 'delete',
				'category' => 'taiwan',
				'file'     => 'spare.gpx',
				'stamp'    => $this->stamp( 'taiwan', 'spare.gpx' ),
			)
		);

		$this->options[ ActionLock::OPTION ] = time();
		$refused                             = $this->send( $body );

		self::assertSame( 409, $refused->get_status() );
		self::assertSame( 'Another file action is running. Try again in a moment.', self::at( (array) $refused->get_data(), 'message' ) );
		self::assertFileExists( $this->base . '/taiwan/spare.gpx' );

		unset( $this->options[ ActionLock::OPTION ] );
		self::assertSame( 200, $this->send( $body )->get_status() );
		self::assertArrayNotHasKey( ActionLock::OPTION, $this->options );
	}

	/**
	 * A successful action is remembered for the page, and taken once.
	 */
	#[Test]
	public function a_success_is_remembered_for_the_page(): void {
		$response = $this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'delete',
					'category' => 'taiwan',
					'file'     => 'spare.gpx',
					'stamp'    => $this->stamp( 'taiwan', 'spare.gpx' ),
				)
			)
		);

		self::assertSame( 200, $response->get_status() );
		self::assertSame(
			array(
				'status'  => 'done',
				'message' => 'Deleted "spare.gpx". It can be restored under "Deleted files".',
				'posts'   => array(),
			),
			$response->get_data()
		);
		self::assertSame( 'Deleted "spare.gpx". It can be restored under "Deleted files".', FilesController::take_result( 7 ) );
		self::assertSame( '', FilesController::take_result( 7 ), 'A message is shown once.' );

		$this->transients['sprocketry_routes_files_result_7'] = array( 'damaged' );
		self::assertSame( '', FilesController::take_result( 7 ) );
	}

	/**
	 * A refusal names the posts with their edit links; a failure is a 500.
	 */
	#[Test]
	public function refusals_and_failures_are_reported(): void {
		$refused = $this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'delete',
					'category' => 'taiwan',
					'file'     => 'ride.gpx',
					'stamp'    => $this->stamp( 'taiwan', 'ride.gpx' ),
				)
			)
		);

		self::assertSame( 409, $refused->get_status() );
		self::assertSame(
			array(
				array(
					'title' => 'Day 1',
					'edit'  => 'https://example.test/wp-admin/post.php?post=1&action=edit',
				),
				array(
					'title' => 'Draft with two maps',
					'edit'  => 'https://example.test/wp-admin/post.php?post=2&action=edit',
				),
			),
			self::array_at( $refused->get_data(), 'posts' )
		);

		// The stand-in can't save posts, so the rename is undone.
		$failed = $this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'rename',
					'category' => 'taiwan',
					'file'     => 'ride.gpx',
					'stamp'    => $this->stamp( 'taiwan', 'ride.gpx' ),
					'name'     => 'new.gpx',
				)
			)
		);

		self::assertSame( 500, $failed->get_status() );
		self::assertFileExists( $this->base . '/taiwan/ride.gpx' );
		self::assertSame( array(), $this->transients );
	}

	/**
	 * Every action reaches the manager.
	 */
	#[Test]
	public function each_action_is_handled(): void {
		$move = $this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'move',
					'category' => 'taiwan',
					'file'     => 'spare.gpx',
					'stamp'    => $this->stamp( 'taiwan', 'spare.gpx' ),
					'target'   => 'japan',
				)
			)
		);
		self::assertSame( 200, $move->get_status() );
		self::assertFileExists( $this->base . '/japan/spare.gpx' );

		$this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'delete',
					'category' => 'japan',
					'file'     => 'spare.gpx',
					'stamp'    => $this->stamp( 'japan', 'spare.gpx' ),
				)
			)
		);
		$id = basename( (string) self::at( (array) glob( $this->base . '/japan/.deleted/*.json' ), 0 ), '.json' );

		$restore = $this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'restore',
					'category' => 'japan',
					'id'       => $id,
				)
			)
		);
		self::assertSame( 200, $restore->get_status() );
		self::assertFileExists( $this->base . '/japan/spare.gpx' );

		$this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'delete',
					'category' => 'japan',
					'file'     => 'spare.gpx',
					'stamp'    => $this->stamp( 'japan', 'spare.gpx' ),
				)
			)
		);
		$id    = basename( (string) self::at( (array) glob( $this->base . '/japan/.deleted/*.json' ), 0 ), '.json' );
		$purge = $this->send(
			(string) wp_json_encode(
				array(
					'action'   => 'purge',
					'category' => 'japan',
					'id'       => $id,
				)
			)
		);
		self::assertSame( 200, $purge->get_status() );
		self::assertSame( array(), (array) glob( $this->base . '/japan/.deleted/*' ) );
	}
}
