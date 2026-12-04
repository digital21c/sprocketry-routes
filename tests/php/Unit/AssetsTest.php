<?php
/**
 * Tests for asset registration and enqueueing.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Plugin;
use Sprocketry\Routes\Rendering\Strings;

/**
 * Verifies handles, URLs, versions and footer loading.
 */
#[CoversClass( Assets::class )]
#[UsesClass( Strings::class )]
final class AssetsTest extends TestCase {

	private const MAIN_FILE = '/wp/wp-content/plugins/sprocketry-routes/sprocketry-routes.php';

	private const URL = 'https://example.test/wp-content/plugins/sprocketry-routes/';

	/**
	 * Registration declares the vendored Leaflet files and the viewer module.
	 */
	#[Test]
	public function it_registers_leaflet_styles_and_the_viewer_module(): void {
		Functions\expect( 'plugin_dir_url' )->once()->with( self::MAIN_FILE )->andReturn( self::URL );

		Functions\expect( 'wp_register_style' )
			->once()
			->with( Assets::LEAFLET_HANDLE, self::URL . 'assets/vendor/leaflet/dist/leaflet.css', array(), '1.9.4' );
		Functions\expect( 'wp_register_style' )
			->once()
			->with( Assets::STYLE_HANDLE, self::URL . 'assets/css/sprocketry-routes.css', array( Assets::LEAFLET_HANDLE ), Plugin::VERSION );
		Functions\expect( 'wp_register_style' )
			->once()
			->with( Assets::ADMIN_STYLE, self::URL . 'assets/css/admin.css', array( Assets::STYLE_HANDLE ), Plugin::VERSION );
		Functions\expect( 'wp_register_script_module' )
			->once()
			->with( Assets::ADMIN_MODULE, self::URL . 'assets/js/admin/index.js', array(), Plugin::VERSION );
		Functions\expect( 'wp_register_script' )
			->once()
			->with( Assets::LEAFLET_HANDLE, self::URL . 'assets/vendor/leaflet/dist/leaflet.js', array(), '1.9.4', array( 'in_footer' => true ) );
		Functions\expect( 'wp_register_script_module' )
			->once()
			->with( Assets::MODULE_ID, self::URL . 'assets/js/viewer/index.js', array(), Plugin::VERSION );
		Functions\expect( 'wp_register_script_module' )
			->once()
			->with( Assets::SETTINGS_MODULE, self::URL . 'assets/js/admin/settings-index.js', array(), Plugin::VERSION );
		Functions\expect( 'wp_register_script_module' )
			->once()
			->with( Assets::CHECK_MODULE, self::URL . 'assets/js/admin/check-index.js', array(), Plugin::VERSION );

		( new Assets( self::MAIN_FILE ) )->register();
	}

	/**
	 * Enqueueing a viewer enqueues the style, Leaflet and the module.
	 */
	#[Test]
	public function it_enqueues_everything_a_viewer_needs(): void {
		Functions\expect( 'wp_enqueue_style' )->once()->with( Assets::STYLE_HANDLE );
		Functions\expect( 'wp_enqueue_script' )->once()->with( Assets::LEAFLET_HANDLE );
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( Assets::MODULE_ID );

		( new Assets( self::MAIN_FILE ) )->enqueue_viewer();
	}

	/**
	 * Enqueueing the admin page enqueues its style, Leaflet and its module.
	 */
	#[Test]
	public function it_enqueues_everything_the_admin_page_needs(): void {
		Functions\expect( 'wp_enqueue_style' )->once()->with( Assets::ADMIN_STYLE );
		Functions\expect( 'wp_enqueue_script' )->once()->with( Assets::LEAFLET_HANDLE );
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( Assets::ADMIN_MODULE );

		( new Assets( self::MAIN_FILE ) )->enqueue_admin();
	}

	/**
	 * The Leaflet version matches the vendored files recorded in vendor.json.
	 */
	#[Test]
	public function the_leaflet_version_matches_vendor_json(): void {
		$manifest = json_decode( (string) file_get_contents( self::PLUGIN_DIR . '/../vendor.json' ), true );

		self::assertSame( Assets::LEAFLET_VERSION, self::at( self::array_at( $manifest, 'leaflet' ), 'version' ) );
	}

	/**
	 * The shortcode check page loads the admin style and its own module only.
	 */
	#[Test]
	public function it_enqueues_what_the_check_page_needs(): void {
		Functions\expect( 'wp_enqueue_style' )->once()->with( Assets::ADMIN_STYLE );
		Functions\expect( 'wp_enqueue_script' )->never();
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( Assets::CHECK_MODULE );

		( new Assets( self::MAIN_FILE ) )->enqueue_check();
	}

	/**
	 * The viewer module's data carries the browser strings, once per page
	 * however many maps it shows, keeping any data already there (SR-31).
	 */
	#[Test]
	public function the_viewer_data_carries_the_browser_strings(): void {
		$data = ( new Assets( self::MAIN_FILE ) )->viewer_data( array( 'other' => 1 ) );

		self::assertSame( Strings::for_browser(), $data['strings'] ?? null );
		self::assertSame( 1, $data['other'] ?? null );
		self::assertSame( array( 'strings' => Strings::for_browser() ), ( new Assets( self::MAIN_FILE ) )->viewer_data( 'not data' ) );
	}
}
