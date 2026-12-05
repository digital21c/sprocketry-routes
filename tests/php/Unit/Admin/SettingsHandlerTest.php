<?php
/**
 * Tests for the settings form handler.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Admin\Confirmation;
use Sprocketry\Routes\Admin\EditOutcome;
use Sprocketry\Routes\Admin\SettingsEditor;
use Sprocketry\Routes\Admin\SettingsHandler;
use Sprocketry\Routes\Admin\SettingsResult;
use Sprocketry\Routes\Admin\UsageScanner;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\GpxViewerImport;
use Sprocketry\Routes\Settings\ImportRecord;
use Sprocketry\Routes\Settings\ImportItem;
use Sprocketry\Routes\Settings\ImportPlan;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Settings\Store;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;

/**
 * Every refused request changes nothing; accepted ones save, remember the
 * result and redirect (settings release criteria 2, 11, 13 and 22).
 */
#[CoversClass( SettingsHandler::class )]
#[CoversClass( SettingsResult::class )]
#[UsesClass( Labels::class )]
#[UsesClass( SettingsEditor::class )]
#[UsesClass( EditOutcome::class )]
#[UsesClass( Confirmation::class )]
#[UsesClass( UsageScanner::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( FieldRules::class )]
#[UsesClass( GpxViewerImport::class )]
#[UsesClass( ImportRecord::class )]
#[UsesClass( ImportItem::class )]
#[UsesClass( ImportPlan::class )]
#[UsesClass( Preset::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Store::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
final class SettingsHandlerTest extends TestCase {

	/**
	 * HTTP status passed to wp_die(), if it was called.
	 *
	 * @var int|null
	 */
	private ?int $died = null;

	/**
	 * Values written with update_option().
	 *
	 * @var list<mixed>
	 */
	private array $writes = array();

	/**
	 * Other options written, by name.
	 *
	 * @var array<string, mixed>
	 */
	private array $others = array();

	/**
	 * Transients written, by name.
	 *
	 * @var array<string, mixed>
	 */
	private array $transients = array();

	/**
	 * Where the handler redirected, if anywhere.
	 *
	 * @var string|null
	 */
	private ?string $redirected = null;

	/**
	 * Stored option value.
	 *
	 * @var mixed
	 */
	private mixed $stored = false;

	/**
	 * Stubs WordPress for an administrator's valid request.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_kses();
		self::stub_shortcode_parser();

		$_SERVER['REQUEST_METHOD'] = 'POST';
		$_POST                     = array();

		Functions\when( 'sanitize_key' )->alias( static fn ( string $key ): string => (string) preg_replace( '/[^a-z0-9_\-]/', '', strtolower( $key ) ) );
		Functions\when( 'wp_unslash' )->alias( static fn ( mixed $value ): mixed => $value );
		Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => 'manage_options' === $capability );
		Functions\when( 'wp_verify_nonce' )->alias( static fn ( string $nonce, string $action ): int|false => 'good-' . $action === $nonce ? 1 : false );
		Functions\when( 'get_option' )->alias( fn ( string $name ): mixed => 'sprocketry_routes_settings' === $name ? $this->stored : false );
		Functions\when( 'update_option' )->alias(
			function ( string $name, mixed $value ): bool {
				if ( 'sprocketry_routes_settings' !== $name ) {
					$this->others[ $name ] = $value;
					return true;
				}

				$this->writes[] = $value;
				$this->stored   = $value;
				return true;
			}
		);
		Functions\when( 'set_transient' )->alias(
			function ( string $name, mixed $value ): bool {
				$this->transients[ $name ] = $value;
				return true;
			}
		);
		Functions\when( 'get_current_user_id' )->justReturn( 5 );
		Functions\when( 'admin_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-admin/' . $path );
		Functions\when( 'wp_die' )->alias(
			function ( string $message, int $status ): never {
				$this->died = $status;
				throw new \RuntimeException( esc_html( $message ) );
			}
		);
	}

	/**
	 * Clears the request globals.
	 */
	protected function tearDown(): void {
		$_POST = array();
		unset( $_SERVER['REQUEST_METHOD'], $_SERVER['CONTENT_LENGTH'] );
		parent::tearDown();
	}

	/**
	 * The handler under test; posts use the "trip" preset.
	 *
	 * @return SettingsHandler
	 */
	private function handler(): SettingsHandler {
		return new SettingsHandler(
			new Store(),
			new SettingsEditor(
				new UsageScanner(
					static fn (): array => array(
						array(
							'id'      => 3,
							'title'   => 'Day 3',
							'content' => '[gpx-view category="t" gpx-file="a.gpx" preset="trip"]',
						),
					)
				)
			),
			function ( string $url ): void {
				$this->redirected = $url;
			}
		);
	}

	/**
	 * Sets up a submission.
	 *
	 * @param string                  $operation Operation.
	 * @param array<array-key, mixed> $fields    Other fields (non-text keys test the handler's filtering).
	 * @param string|null             $nonce     Nonce, or null for the valid one.
	 */
	private static function post( string $operation, array $fields = array(), ?string $nonce = null ): void {
		$_POST = array(
			'action'    => 'sprocketry_routes_settings',
			'operation' => $operation,
			'_wpnonce'  => $nonce ?? 'good-sprocketry_routes_settings_' . $operation,
		) + $fields;
	}

	/**
	 * The result remembered for the user.
	 *
	 * @return array<mixed>
	 */
	private function remembered(): array {
		return self::array_at( $this->transients, 'sprocketry_routes_settings_result_5' );
	}

	/**
	 * Refused requests stop with a generic error and change nothing (criterion 2).
	 *
	 * @param string      $check     Which check fails.
	 * @param string|null $nonce     Nonce to send (null: valid).
	 * @param string      $operation Operation.
	 */
	#[Test]
	#[DataProvider( 'refused_requests' )]
	public function refused_requests_change_nothing( string $check, ?string $nonce, string $operation ): void {
		self::post( $operation, array( 'width' => '9' ), $nonce );

		match ( $check ) {
			'GET'          => $_SERVER['REQUEST_METHOD'] = 'GET',
			'no method'    => $_SERVER['REQUEST_METHOD'] = array( 'POST' ),
			'logged out'   => Functions\when( 'current_user_can' )->justReturn( false ),
			'editor'       => Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => in_array( $capability, array( 'edit_others_posts', 'edit_posts' ), true ) ),
			'author'       => Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => in_array( $capability, array( 'publish_posts', 'edit_published_posts', 'upload_files', 'edit_posts', 'read' ), true ) ),
			'contributor'  => Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => in_array( $capability, array( 'edit_posts', 'read' ), true ) ),
			'subscriber'   => Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => 'read' === $capability ),
			'oversized'    => $_SERVER['CONTENT_LENGTH'] = (string) ( SettingsHandler::MAX_BODY_BYTES + 1 ),
			'no operation' => $_POST['operation']        = array( 'display' ),
			default        => null,
		};

		try {
			$this->handler()->handle();
			self::fail( 'The request was not refused.' );
		} catch ( \RuntimeException $refused ) {
			self::assertSame( 'Sorry, that request could not be completed.', $refused->getMessage() );
			self::assertSame( 403, $this->died );
		}

		self::assertSame( array(), $this->writes );
		self::assertSame( array(), $this->transients );
		self::assertNull( $this->redirected );
	}

	/**
	 * Requests that must be refused.
	 *
	 * @return array<string, array{string, string|null, string}>
	 */
	public static function refused_requests(): array {
		return array(
			'GET request'                => array( 'GET', null, 'display' ),
			'method missing'             => array( 'no method', null, 'display' ),
			'logged out'                 => array( 'logged out', null, 'display' ),
			'editor (no manage_options)' => array( 'editor', null, 'display' ),
			'author'                     => array( 'author', null, 'display' ),
			'contributor'                => array( 'contributor', null, 'display' ),
			'subscriber'                 => array( 'subscriber', null, 'display' ),
			'oversized request'          => array( 'oversized', null, 'display' ),
			'missing nonce'              => array( 'nonce', '', 'display' ),
			'wrong nonce'                => array( 'nonce', 'forged', 'display' ),
			'expired nonce'              => array( 'nonce', 'expired-nonce', 'display' ),
			'nonce for another form'     => array( 'nonce', 'good-sprocketry_routes_settings_tolerances', 'display' ),
			'unknown operation'          => array( 'nonce', 'good-sprocketry_routes_settings_drop', 'drop' ),
			'operation not text'         => array( 'no operation', null, 'display' ),
		);
	}

	/**
	 * Nonce expiry is WordPress's decision: wp_verify_nonce() returns false
	 * for an expired nonce, which is refused above, and 2 for one that is
	 * older than half its life but still valid, which is accepted (code
	 * review CR-15).
	 */
	#[Test]
	public function a_nonce_in_its_second_half_life_is_accepted(): void {
		Functions\when( 'wp_verify_nonce' )->justReturn( 2 );
		self::post(
			'tolerances',
			array(
				'lateral'   => '9',
				'elevation' => '4',
			),
			'older-but-valid'
		);

		$this->handler()->handle();

		self::assertSame( 9.0, Store::from_stored( $this->stored )->lateral );
	}

	/**
	 * A provider key or preset name written as a path is rejected as a
	 * value and stored nowhere (code review CR-15).
	 */
	#[Test]
	public function a_path_as_a_name_is_rejected(): void {
		self::post(
			'save-preset',
			array(
				'name'   => '../../wp-config',
				'values' => array( 'width' => '9' ),
			)
		);

		$this->handler()->handle();

		self::assertSame( array(), Store::from_stored( $this->stored )->presets );
		self::assertSame( array( 'name' ), array_keys( self::array_at( $this->remembered(), 'errors' ) ) );
	}

	/**
	 * A valid save stores the settings, remembers the outcome and redirects to the page.
	 */
	#[Test]
	public function a_valid_save_is_stored_and_reported(): void {
		self::post(
			'tolerances',
			array(
				'lateral'   => '12.5',
				'elevation' => 'x',
			)
		);

		$this->handler()->handle();

		self::assertSame( 12.5, Store::from_stored( $this->stored )->lateral );
		self::assertSame( 'https://example.test/wp-admin/options-general.php?page=sprocketry-routes', $this->redirected );

		$result = $this->remembered();
		self::assertSame( 'tolerances', self::at( $result, 'operation' ) );
		self::assertSame( 'Point reduction defaults saved.', self::at( $result, 'message' ) );
		self::assertSame( array( 'elevation' ), array_keys( self::array_at( $result, 'errors' ) ) );
		self::assertSame( array( 'elevation' => 'x' ), self::at( $result, 'rejected' ), 'The rejected text is shown again for correcting.' );
		self::assertNull( self::at( $result, 'confirm' ) );
	}

	/**
	 * Every operation reaches its form rule.
	 *
	 * @param string               $operation Operation.
	 * @param array<string, mixed> $fields    Fields.
	 * @param string               $message   Expected message.
	 */
	#[Test]
	#[DataProvider( 'operations' )]
	public function each_operation_is_handled( string $operation, array $fields, string $message ): void {
		$this->stored = Store::to_stored(
			SiteSettings::defaults()->with_presets( array( 'quiet' => new Preset( 'quiet', '', array() ) ) )
		);
		Functions\when( 'get_option' )->alias(
			fn ( string $name ): mixed => match ( $name ) {
				'sprocketry_routes_settings' => $this->stored,
				'gpx_viewer_options'         => array( 'distance_unit' => 'mi' ),
				default                      => false,
			}
		);
		self::post( $operation, $fields );

		$this->handler()->handle();

		self::assertSame( $message, self::at( $this->remembered(), 'message' ) );
	}

	/**
	 * Operations and what they report.
	 *
	 * @return array<string, array{string, array<string, mixed>, string}>
	 */
	public static function operations(): array {
		return array(
			'display'         => array( 'display', array( 'color' => '#123456' ), 'Map display defaults saved.' ),
			'restore-display' => array( 'restore-display', array(), 'The map display defaults are back to the built-in ones.' ),
			'providers'       => array(
				'providers',
				array(
					'enabled' => array( 'osm' => '1' ),
					'default' => 'osm',
				),
				'Map providers saved.',
			),
			'save-provider'   => array(
				'save-provider',
				array(
					'key'         => 'plain',
					'label'       => 'Plain',
					'url'         => 'https://t.example/{z}/{x}/{y}.png',
					'attribution' => 'Example',
					'max-zoom'    => '18',
				),
				'Map provider "Plain" saved.',
			),
			'delete-provider' => array( 'delete-provider', array( 'key' => 'gone' ), '' ),
			'save-preset'     => array( 'save-preset', array( 'name' => 'trip' ), 'Preset "trip" saved.' ),
			'delete-preset'   => array( 'delete-preset', array( 'name' => 'quiet' ), 'Preset "quiet" deleted.' ),
			'import'          => array( 'import', array(), 'GPX Viewer\'s settings imported. GPX Viewer\'s own settings were not changed.' ),
		);
	}

	/**
	 * A change needing confirmation saves nothing and remembers what to resend,
	 * without the nonce; confirming applies it (criterion 13).
	 */
	#[Test]
	public function a_change_in_use_is_confirmed_before_saving(): void {
		$this->stored = Store::to_stored( SiteSettings::defaults()->with_presets( array( 'trip' => new Preset( 'trip', '', array() ) ) ) );
		$before       = $this->stored;

		self::post(
			'delete-preset',
			array(
				'name'  => 'trip',
				'extra' => array(
					'a' => 'b',
					5   => 'numeric key',
				),
				7       => 'numeric',
				'list'  => array( array( 'nested' ) ),
				'num'   => 5,
			)
		);
		$this->handler()->handle();

		self::assertSame( $before, $this->stored );
		self::assertSame( array(), $this->writes );

		$confirm = self::array_at( $this->remembered(), 'confirm' );
		self::assertSame( array( 3 ), array_column( self::array_at( $confirm, 'posts' ), 'id' ) );
		self::assertSame(
			array(
				'operation' => 'delete-preset',
				'name'      => 'trip',
				'extra'     => array( 'a' => 'b' ),
				'list'      => array(),
			),
			self::at( $confirm, 'fields' )
		);

		self::post(
			'delete-preset',
			array(
				'name'      => 'trip',
				'confirmed' => '1',
			)
		);
		$this->handler()->handle();

		self::assertSame( array(), Store::from_stored( $this->stored )->presets );
	}

	/**
	 * A rejected API key is never stored or shown again (criterion 11).
	 */
	#[Test]
	public function a_rejected_api_key_is_not_remembered(): void {
		self::post(
			'save-provider',
			array(
				'key'         => 'keyed',
				'label'       => 'Keyed',
				'url'         => 'https://t.example/{z}/{x}/{y}.png?k={apikey}',
				'attribution' => 'Example',
				'max-zoom'    => '99',
				'api-key'     => 'secret key',
			)
		);

		$this->handler()->handle();

		$result = $this->remembered();
		self::assertArrayHasKey( 'api-key', self::array_at( $result, 'errors' ) );
		self::assertSame( array( 'max-zoom' => '99' ), self::at( $result, 'rejected' ) );
		self::assertStringNotContainsString( 'secret', (string) wp_json_encode( $this->transients ) );
	}

	/**
	 * Rejected preset values are remembered by their form field.
	 */
	#[Test]
	public function rejected_preset_values_are_remembered(): void {
		self::post(
			'save-preset',
			array(
				'name'   => 'new',
				'values' => array( 'width' => '99' ),
			)
		);

		$this->handler()->handle();

		self::assertSame( array( 'values-width' => '99' ), self::at( $this->remembered(), 'rejected' ) );
	}

	/**
	 * Settings saved by a newer version are not changed, and the editor is
	 * told why (SR-22).
	 */
	#[Test]
	public function settings_from_a_newer_version_are_refused(): void {
		$this->stored = array( 'version' => Store::VERSION + 1 );
		self::post( 'display', array( 'color' => '#123456' ) );

		$this->handler()->handle();

		self::assertSame( '', self::at( $this->remembered(), 'message' ) );
		$error = self::at( self::array_at( $this->remembered(), 'errors' ), 'save' );
		self::assertIsString( $error );
		self::assertStringContainsString( 'saved by a newer version of Sprocketry Routes', $error );
		self::assertSame( array( 'version' => Store::VERSION + 1 ), $this->stored );
	}

	/**
	 * A saved import records when it happened, so the page can say so (1.0.0).
	 */
	#[Test]
	public function a_saved_import_is_recorded(): void {
		Functions\when( 'get_option' )->alias(
			fn ( string $name ): mixed => match ( $name ) {
				'sprocketry_routes_settings' => $this->stored,
				'gpx_viewer_options'         => array( 'distance_unit' => 'mi' ),
				default                      => false,
			}
		);
		self::post( 'import' );

		$before = time();
		$this->handler()->handle();

		$when = $this->others['sprocketry_routes_gpx_viewer_imported'] ?? null;
		self::assertIsInt( $when );
		self::assertGreaterThanOrEqual( $before, $when );
		self::assertLessThanOrEqual( time(), $when );
	}

	/**
	 * An import that was not saved, and every other operation, records nothing (1.0.0).
	 *
	 * @param string $situation What happens.
	 */
	#[Test]
	#[DataProvider( 'unrecorded_imports' )]
	public function only_a_saved_import_is_recorded( string $situation ): void {
		$old = 'nothing to import' === $situation ? false : array( 'distance_unit' => 'mi' );
		Functions\when( 'get_option' )->alias(
			fn ( string $name ): mixed => match ( $name ) {
				'sprocketry_routes_settings' => $this->stored,
				'gpx_viewer_options'         => $old,
				default                      => false,
			}
		);

		if ( 'failed write' === $situation ) {
			Functions\when( 'update_option' )->alias(
				function ( string $name, mixed $value ): bool {
					$this->others[ $name ] = $value;
					return false;
				}
			);
		}

		if ( 'newer version' === $situation ) {
			$this->stored = array( 'version' => Store::VERSION + 1 );
		}

		self::post( 'another operation' === $situation ? 'tolerances' : 'import', array( 'lateral' => '12' ) );
		$this->handler()->handle();

		self::assertArrayNotHasKey( 'sprocketry_routes_gpx_viewer_imported', $this->others );
	}

	/**
	 * Cases where no import is recorded.
	 *
	 * @return array<string, array{string}>
	 */
	public static function unrecorded_imports(): array {
		return array(
			'failed write'      => array( 'failed write' ),
			'newer version'     => array( 'newer version' ),
			'nothing to import' => array( 'nothing to import' ),
			'another operation' => array( 'another operation' ),
		);
	}

	/**
	 * A failed write reports the failure instead of success.
	 */
	#[Test]
	public function a_failed_write_is_reported(): void {
		Functions\when( 'update_option' )->justReturn( false );
		self::post( 'display', array( 'color' => '#123456' ) );

		$this->handler()->handle();

		self::assertSame( '', self::at( $this->remembered(), 'message' ) );
		self::assertSame( array( 'save' => 'The settings could not be saved. Please try again.' ), self::at( $this->remembered(), 'errors' ) );
	}

	/**
	 * The remembered result is read once, re-checked, and then forgotten.
	 */
	#[Test]
	public function results_are_read_once_and_re_checked(): void {
		$deleted = array();
		$stored  = array(
			'operation' => 'display',
			'target'    => '',
			'message'   => 'Saved.',
			'errors'    => array( 'width' => 'Not saved' ),
			'rejected'  => array( 'width' => '99' ),
			'confirm'   => array(
				'message' => 'Sure?',
				3         => 'x',
			),
		);

		Functions\when( 'delete_transient' )->alias(
			static function ( string $name ) use ( &$deleted ): bool {
				$deleted[] = $name;
				return true;
			}
		);
		Functions\when( 'get_transient' )->justReturn( $stored );

		$result = SettingsResult::take( 5 );

		self::assertNotNull( $result );
		self::assertTrue( $result->is_for( 'display' ) );
		self::assertFalse( $result->is_for( 'display', 'x' ) );
		self::assertSame( array( 'message' => 'Sure?' ), $result->confirm );
		self::assertSame( array( 'sprocketry_routes_settings_result_5' ), $deleted );

		foreach ( array( 'x', array(), array( 'errors' => array( 1 => 'x' ) ) + $stored, array( 'rejected' => array( 'a' => 1 ) ) + $stored, array( 'rejected' => 'x' ) + $stored, array( 'confirm' => 'x' ) + $stored ) as $damaged ) {
			Functions\when( 'get_transient' )->justReturn( $damaged );
			self::assertNull( SettingsResult::take( 5 ) );
		}

		Functions\when( 'get_transient' )->justReturn( false );
		self::assertNull( SettingsResult::take( 5 ) );
	}
}
