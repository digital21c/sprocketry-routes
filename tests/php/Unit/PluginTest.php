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
use Sprocketry\Routes\Plugin;
use Sprocketry\Routes\Shortcode\GpxViewShortcode;

/**
 * Verifies hook registration and translation loading.
 */
#[CoversClass( Plugin::class )]
#[UsesClass( Assets::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( GpxViewShortcode::class )]
#[UsesClass( Providers::class )]
final class PluginTest extends TestCase {

	/**
	 * Registering hooks translation loading and booting onto init.
	 */
	#[Test]
	public function it_hooks_translation_loading_and_boot_onto_init(): void {
		$plugin = new Plugin( '/wp/wp-content/plugins/sprocketry-routes/sprocketry-routes.php' );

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
		Functions\expect( 'wp_register_style' )->twice();
		Functions\expect( 'wp_register_script' )->once();
		Functions\expect( 'wp_register_script_module' )->once();
		Functions\expect( 'add_shortcode' )
			->once()
			->with( 'gpx-view', \Mockery::on( static fn ( mixed $callback ): bool => is_array( $callback ) && ( $callback[0] ?? null ) instanceof GpxViewShortcode ) );

		( new Plugin( '/p/sprocketry-routes.php' ) )->boot();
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
