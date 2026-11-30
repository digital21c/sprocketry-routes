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
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Plugin;

/**
 * Verifies hook registration and translation loading.
 */
#[CoversClass( Plugin::class )]
final class PluginTest extends TestCase {

	/**
	 * Registering hooks translation loading onto init.
	 */
	#[Test]
	public function it_hooks_translation_loading_onto_init(): void {
		$plugin = new Plugin( '/wp/wp-content/plugins/sprocketry-routes/sprocketry-routes.php' );

		$plugin->register();

		self::assertNotFalse( has_action( 'init', array( $plugin, 'load_textdomain' ) ) );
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
