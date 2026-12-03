<?php
/**
 * Tests for the GPX Files page and the clash notice.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Admin\ClashNotice;
use Sprocketry\Routes\Admin\GpxFilesPage;
use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Settings\FieldRules;

/**
 * Verifies access, the page's structure, its configuration and the library list
 * (upload release criteria 1, 19, 25).
 */
#[CoversClass( GpxFilesPage::class )]
#[CoversClass( ClashNotice::class )]
#[UsesClass( Format::class )]
#[UsesClass( Assets::class )]
#[UsesClass( Library::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( HtaccessProtection::class )]
#[UsesClass( Strings::class )]
#[UsesClass( Providers::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( NameRules::class )]
#[UsesClass( FieldRules::class )]
final class AdminTest extends TestCase {

	/**
	 * Temporary uploads/gpx folder.
	 *
	 * @var string
	 */
	private string $base = '';

	/**
	 * Whether the protection was ensured during the test.
	 *
	 * @var bool
	 */
	private bool $ensured = false;

	/**
	 * Site-wide settings the page sees.
	 *
	 * @var SiteSettings|null
	 */
	private ?SiteSettings $site = null;

	/**
	 * Creates a library with one file and stubs WordPress functions.
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->base = sys_get_temp_dir() . '/spr-routes-admin-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base . '/taiwan', 0777, true );
		file_put_contents( $this->base . '/taiwan/Kenting (Loop).gpx', '<gpx><trk><trkseg><trkpt/><trkpt/></trkseg></trk></gpx>' );
		file_put_contents( $this->base . '/taiwan/ok.gpx', '<gpx><rte><rtept/><rtept/><rtept/></rte></gpx>' );

		Functions\when( 'get_categories' )->justReturn(
			array(
				new \WP_Term(
					(object) array(
						'slug' => 'taiwan',
						'name' => 'Taiwan "2026"',
					)
				),
				new \WP_Term(
					(object) array(
						'slug' => 'empty',
						'name' => 'Empty',
					)
				),
			)
		);
		Functions\when( 'size_format' )->alias( static fn ( int $bytes ): string => $bytes . ' B' );
		Functions\when( 'wp_date' )->justReturn( '2 December 2026 10:00' );
		Functions\when( 'get_option' )->justReturn( false );
		Functions\when( 'rest_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-json/' . $path );
		Functions\when( 'wp_create_nonce' )->justReturn( 'nonce123' );
		Functions\when( 'get_user_locale' )->justReturn( 'en_AU' );
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		foreach ( (array) glob( $this->base . '/taiwan/*' ) as $file ) {
			unlink( (string) $file );
		}
		rmdir( $this->base . '/taiwan' );
		rmdir( $this->base );
		parent::tearDown();
	}

	/**
	 * The page under test.
	 *
	 * @return GpxFilesPage
	 */
	private function page(): GpxFilesPage {
		return new GpxFilesPage(
			fn (): Library => new Library( $this->base, 'https://example.test/gpx' ),
			function (): HtaccessProtection {
				$this->ensured = true;
				Functions\when( 'wp_mkdir_p' )->justReturn( true );
				Functions\when( 'insert_with_markers' )->justReturn( true );

				return new HtaccessProtection( $this->base );
			},
			fn (): SiteSettings => $this->site ?? SiteSettings::defaults(),
			new Assets( '/p/sprocketry-routes.php' )
		);
	}

	/**
	 * Renders the page and returns its HTML.
	 *
	 * @param GpxFilesPage $page Page.
	 * @return string HTML.
	 */
	private static function render( GpxFilesPage $page ): string {
		ob_start();

		try {
			$page->render();
		} finally {
			$html = (string) ob_get_clean();
		}

		return $html;
	}

	/**
	 * The menu item needs edit_others_posts (criterion 1).
	 */
	#[Test]
	public function the_menu_item_needs_edit_others_posts(): void {
		Functions\expect( 'add_menu_page' )
			->once()
			->with( 'GPX Files', 'GPX Files', 'edit_others_posts', 'sprocketry-routes-files', \Mockery::type( 'array' ), 'dashicons-location-alt', 50 )
			->andReturn( 'toplevel_page_sprocketry-routes-files' );

		$this->page()->add_menu();
	}

	/**
	 * Assets load on this page only.
	 */
	#[Test]
	public function assets_load_on_this_page_only(): void {
		$page = $this->page();
		Functions\when( 'add_menu_page' )->justReturn( 'toplevel_page_sprocketry-routes-files' );
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( Assets::ADMIN_MODULE );
		Functions\when( 'wp_enqueue_style' )->justReturn( null );
		Functions\when( 'wp_enqueue_script' )->justReturn( null );

		$page->enqueue( 'toplevel_page_sprocketry-routes-files' );
		$page->add_menu();
		$page->enqueue( 'edit.php' );
		$page->enqueue( 'toplevel_page_sprocketry-routes-files' );
	}

	/**
	 * Opening the page without permission is refused, even by direct address (criterion 1).
	 */
	#[Test]
	public function the_page_refuses_users_without_permission(): void {
		Functions\when( 'current_user_can' )->justReturn( false );
		Functions\expect( 'wp_die' )->once()->andThrow( new \RuntimeException( 'died' ) );

		$this->expectExceptionMessage( 'died' );

		self::render( $this->page() );
	}

	/**
	 * The page ensures the protection and shows the upload form, protection status and library (criterion 19),
	 * with a label for every control and a name for every button (criterion 27).
	 */
	#[Test]
	public function the_page_shows_form_status_and_library(): void {
		Functions\when( 'current_user_can' )->justReturn( true );

		$html = self::render( $this->page() );

		self::assertTrue( $this->ensured );
		self::assertStringContainsString( '<h1>GPX Files</h1>', $html );
		self::assertStringContainsString( '<input type="file" id="spr-routes-file"', $html );
		// Code review CR-11: the tolerance message is announced with both inputs.
		self::assertMatchesRegularExpression( '/id="spr-routes-lateral"[^>]*aria-describedby="spr-routes-tolerance-problem"/', $html );
		self::assertMatchesRegularExpression( '/id="spr-routes-elevation"[^>]*aria-describedby="spr-routes-tolerance-problem"/', $html );
		self::assertStringContainsString( 'id="spr-routes-tolerance-problem"', $html );
		self::assertStringContainsString( 'class="spr-routes-admin__protection" role="status">Checking…', $html );
		self::assertStringContainsString( '<h3>Taiwan &quot;2026&quot;</h3>', $html );
		self::assertStringContainsString( '>Kenting (Loop).gpx</a>', $html );
		self::assertStringContainsString( '<td>2</td>', $html, 'Point count for the track file.' );
		self::assertStringContainsString( '<td>3</td>', $html, 'Point count for the route file.' );
		self::assertStringContainsString( 'data-shortcode="[gpx-view category=&quot;taiwan&quot; gpx-file=&quot;ok.gpx&quot;]"', $html );
		// Code review CR-35: each Copy button is described by its file's name.
		self::assertMatchesRegularExpression( '/download="ok\.gpx" id="(spr-routes-file-\d+)">.*aria-describedby="\1"/s', $html );
		self::assertStringNotContainsString( '<h3>Empty</h3>', $html );
	}

	/**
	 * The configuration carries categories, existing files, limits, the probe and strings.
	 */
	#[Test]
	public function the_page_passes_its_configuration(): void {
		Functions\when( 'current_user_can' )->justReturn( true );

		$html = self::render( $this->page() );
		self::assertSame( 1, preg_match( '#<script type="application/json" class="spr-routes-admin__config">(.*?)</script>#s', $html, $match ) );
		$config = json_decode( $match[1], true );
		self::assertIsArray( $config );

		self::assertSame( 'https://example.test/wp-json/sprocketry-routes/v1/tracks', self::at( $config, 'restUrl' ) );
		self::assertSame( 'nonce123', self::at( $config, 'nonce' ) );
		self::assertSame( 'en-AU', self::at( $config, 'locale' ) );
		self::assertSame(
			array(
				'maxBytes'  => 20971520,
				'maxPoints' => 200000,
			),
			self::at( $config, 'limits' )
		);
		self::assertSame(
			array(
				'fileUrl'   => 'https://example.test/gpx/taiwan/Kenting%20%28Loop%29.gpx',
				'folderUrl' => 'https://example.test/gpx/',
			),
			self::at( $config, 'probe' )
		);

		$categories = self::array_at( $config, 'categories' );
		$taiwan     = self::array_at( $categories, 0 );

		self::assertSame( 'taiwan', self::at( $taiwan, 'slug' ) );
		self::assertSame(
			array(
				'size'     => '46 B',
				'modified' => '2 December 2026 10:00',
			),
			self::at( self::array_at( $taiwan, 'files' ), 'ok.gpx' )
		);
		self::assertSame( array(), self::at( self::array_at( $categories, 1 ), 'files' ) );
		self::assertSame( Strings::for_admin(), self::at( $config, 'strings' ) );
		self::assertSame( array( 'osm', 'opentopomap', 'cyclosm' ), array_keys( self::array_at( $config, 'tiles' ) ) );
		self::assertSame( 'osm', self::at( $config, 'tile' ) );
		self::assertSame(
			array(
				'lateral'   => 8,
				'elevation' => 4,
			),
			self::at( $config, 'tolerances' )
		);
	}

	/**
	 * The upload page starts from the saved tolerances and offers only enabled
	 * providers, starting with the default (settings release criterion 8).
	 */
	#[Test]
	public function the_configuration_follows_the_site_settings(): void {
		Functions\when( 'current_user_can' )->justReturn( true );

		$providers  = Providers::builtins( array( 'osm' => false ) );
		$this->site = SiteSettings::defaults()
			->with_providers( $providers )
			->with_display( array( 'tiles' => 'cyclosm' ) )
			->with_tolerances( 12.5, 2.0 );

		self::assertSame( 1, preg_match( '#<script type="application/json" class="spr-routes-admin__config">(.*?)</script>#s', self::render( $this->page() ), $match ) );
		$config = json_decode( $match[1], true );
		self::assertIsArray( $config );

		self::assertSame( array( 'opentopomap', 'cyclosm' ), array_keys( self::array_at( $config, 'tiles' ) ) );
		self::assertSame( 'cyclosm', self::at( $config, 'tile' ) );
		self::assertSame(
			array(
				'lateral'   => 12.5,
				'elevation' => 2,
			),
			self::at( $config, 'tolerances' )
		);
	}

	/**
	 * With an empty library, the page says so and has nothing to test the protection with.
	 */
	#[Test]
	public function an_empty_library_is_explained(): void {
		Functions\when( 'current_user_can' )->justReturn( true );
		Functions\when( 'get_categories' )->justReturn( array() );

		$html = self::render( $this->page() );

		self::assertStringContainsString( 'There are no GPX files yet.', $html );
		self::assertStringContainsString( '"fileUrl":null', $html );
	}

	/**
	 * The clash notice shows only to plugin managers while GPX Viewer is active (criterion 25).
	 */
	#[Test]
	public function the_clash_notice_shows_only_when_gpx_viewer_is_active(): void {
		$notice = new ClashNotice();

		Functions\when( 'current_user_can' )->justReturn( true );
		Functions\when( 'is_plugin_active' )->alias( static fn ( string $plugin ): bool => 'gpx-viewer/gpx-viewer.php' === $plugin );
		ob_start();
		$notice->render();
		$shown = (string) ob_get_clean();

		Functions\when( 'is_plugin_active' )->justReturn( false );
		ob_start();
		$notice->render();
		$inactive = (string) ob_get_clean();

		Functions\when( 'current_user_can' )->justReturn( false );
		ob_start();
		$notice->render();
		$not_allowed = (string) ob_get_clean();

		self::assertStringContainsString( '<div class="notice notice-warning"><p>GPX Viewer and Sprocketry Routes both handle', $shown );
		self::assertStringContainsString( 'deleting it removes the whole GPX folder', $shown );
		self::assertSame( '', $inactive );
		self::assertSame( '', $not_allowed );
	}
}
