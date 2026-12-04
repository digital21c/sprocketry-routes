<?php
/**
 * Tests for the Plugin class.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Assets;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Rest\FilesController;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Plugin;
use Sprocketry\Routes\Shortcode\GpxViewShortcode;
use Sprocketry\Routes\Admin\ClashNotice;
use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Admin\ShortcodeCheckPage;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Admin\SettingsEditor;
use Sprocketry\Routes\Admin\SettingsForms;
use Sprocketry\Routes\Admin\SettingsHandler;
use Sprocketry\Routes\Admin\SettingsPage;
use Sprocketry\Routes\Admin\UsageScanner;
use Sprocketry\Routes\Settings\Store;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Rest\UploadController;
use Sprocketry\Routes\Gpx\Library;

/**
 * Verifies hook registration and translation loading.
 */
#[CoversClass( Plugin::class )]
#[UsesClass( Format::class )]
#[UsesClass( Assets::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( GpxViewShortcode::class )]
#[UsesClass( Providers::class )]
#[UsesClass( UploadController::class )]
#[UsesClass( GpxFilesPage::class )]
#[UsesClass( ShortcodeCheckPage::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( ClashNotice::class )]
#[UsesClass( SettingsEditor::class )]
#[UsesClass( SettingsForms::class )]
#[UsesClass( SettingsHandler::class )]
#[UsesClass( SettingsPage::class )]
#[UsesClass( UsageScanner::class )]
#[UsesClass( Store::class )]
#[UsesClass( HtaccessProtection::class )]
#[UsesClass( Library::class )]
#[UsesClass( FilesController::class )]
final class PluginTest extends TestCase {

	/**
	 * Registering hooks translation loading and booting onto init.
	 */
	#[Test]
	public function it_hooks_translation_loading_and_boot_onto_init(): void {
		$plugin = new Plugin( '/wp/wp-content/plugins/sprocketry-routes/sprocketry-routes.php' );

		Functions\expect( 'register_activation_hook' )
			->once()
			->with( '/wp/wp-content/plugins/sprocketry-routes/sprocketry-routes.php', array( Plugin::class, 'activate' ) );

		$plugin->register();

		self::assertNotFalse( has_action( 'init', array( $plugin, 'load_textdomain' ) ) );
		self::assertNotFalse( has_action( 'init', array( $plugin, 'boot' ) ) );
	}

	/**
	 * Booting registers the assets and the [gpx-view] shortcode.
	 */
	#[Test]
	public function booting_registers_assets_and_the_shortcode(): void {
		Functions\when( 'plugin_dir_url' )->justReturn( 'https://example.test/p/' );
		Functions\when( 'is_admin' )->justReturn( false );
		Functions\expect( 'wp_register_style' )->times( 3 );
		Functions\expect( 'wp_register_script' )->once();
		Functions\expect( 'wp_register_script_module' )->times( 4 );
		Functions\expect( 'add_shortcode' )
			->once()
			->with( 'gpx-view', \Mockery::on( static fn ( mixed $callback ): bool => is_array( $callback ) && ( $callback[0] ?? null ) instanceof GpxViewShortcode ) );

		$plugin = new Plugin( '/p/sprocketry-routes.php' );
		$plugin->boot();

		self::assertTrue( has_action( 'rest_api_init' ) );
		// The browser strings travel once per page, as the viewer module's data (SR-31).
		self::assertTrue( has_filter( 'script_module_data_' . Assets::MODULE_ID ) );
		self::assertFalse( has_action( 'admin_menu' ), 'The admin page is not registered outside the admin.' );
	}

	/**
	 * In the admin, booting also adds the GPX Files page, the settings page and its handler, and the notices.
	 */
	#[Test]
	public function booting_in_the_admin_adds_the_page_and_notice(): void {
		Functions\when( 'plugin_dir_url' )->justReturn( 'https://example.test/p/' );
		Functions\when( 'is_admin' )->justReturn( true );
		Functions\when( 'wp_register_style' )->justReturn( true );
		Functions\when( 'wp_register_script' )->justReturn( true );
		Functions\when( 'wp_register_script_module' )->justReturn( null );
		Functions\when( 'add_shortcode' )->justReturn( null );

		( new Plugin( '/p/sprocketry-routes.php' ) )->boot();

		self::assertTrue( has_action( 'admin_menu' ) );
		self::assertTrue( has_action( 'admin_enqueue_scripts' ) );
		self::assertTrue( has_action( 'admin_notices' ) );
		self::assertTrue( has_action( 'admin_post_sprocketry_routes_settings' ), 'The settings forms are handled.' );
		self::assertFalse( has_action( 'admin_post_nopriv_sprocketry_routes_settings' ), 'Logged-out visitors have no handler.' );
	}

	/**
	 * Activation puts the folder protection in place.
	 */
	#[Test]
	public function activation_protects_the_gpx_folder(): void {
		Functions\when( 'wp_upload_dir' )->justReturn( array( 'basedir' => '/up' ) );
		Functions\expect( 'wp_mkdir_p' )->once()->with( '/up/gpx' )->andReturn( true );
		Functions\expect( 'insert_with_markers' )->once()->andReturn( true );

		Plugin::activate();
	}

	/**
	 * Inside a post, editors are those who can edit that post.
	 */
	#[Test]
	public function inside_a_post_editors_can_edit_that_post(): void {
		Functions\when( 'get_the_ID' )->justReturn( 42 );
		Functions\expect( 'current_user_can' )->once()->with( 'edit_post', 42 )->andReturn( true );

		self::assertTrue( Plugin::current_user_is_editor() );
	}

	/**
	 * Outside a post, editors are those who can edit others' posts.
	 */
	#[Test]
	public function outside_a_post_editors_can_edit_others_posts(): void {
		Functions\when( 'get_the_ID' )->justReturn( false );
		Functions\expect( 'current_user_can' )->once()->with( 'edit_others_posts' )->andReturn( false );

		self::assertFalse( Plugin::current_user_is_editor() );
	}

	/**
	 * Translations load from the plugin's own languages folder.
	 */
	#[Test]
	public function it_loads_translations_from_the_languages_folder(): void {
		$main_file = '/wp/wp-content/plugins/sprocketry-routes/sprocketry-routes.php';

		Functions\expect( 'plugin_basename' )
			->once()
			->with( $main_file )
			->andReturn( 'sprocketry-routes/sprocketry-routes.php' );

		Functions\expect( 'load_plugin_textdomain' )
			->once()
			->with( 'sprocketry-routes', false, 'sprocketry-routes/languages' )
			->andReturn( true );

		( new Plugin( $main_file ) )->load_textdomain();
	}
}
