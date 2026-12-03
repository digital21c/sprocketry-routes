<?php
/**
 * Tests for the [gpx-view] shortcode.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Shortcode;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\SiteSettings;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Gpx\LookupFailure;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Rendering\ViewerRenderer;
use Sprocketry\Routes\Settings\Problem;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Shortcode\GpxViewShortcode;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Upload\NameRules;

/**
 * Verifies how each shortcode form is handled.
 */
#[CoversClass( GpxViewShortcode::class )]
#[CoversClass( MapInspector::class )]
#[CoversClass( Inspection::class )]
#[UsesClass( Assets::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Library::class )]
#[UsesClass( LookupFailure::class )]
#[UsesClass( Strings::class )]
#[UsesClass( ViewerRenderer::class )]
#[UsesClass( Problem::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( Providers::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Preset::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Format::class )]
#[UsesClass( NameRules::class )]
final class GpxViewShortcodeTest extends TestCase {

	/**
	 * Temporary library folder.
	 *
	 * @var string
	 */
	private string $base = '';

	/**
	 * Script modules enqueued during the test.
	 *
	 * @var list<string>
	 */
	private array $enqueued_modules = array();

	/**
	 * Site-wide settings the shortcode sees.
	 *
	 * @var SiteSettings|null
	 */
	private ?SiteSettings $site = null;

	/**
	 * Creates a library with one file and stubs WordPress lookups.
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->base = sys_get_temp_dir() . '/spr-routes-sc-' . bin2hex( random_bytes( 6 ) );
		mkdir( $this->base . '/taiwan', 0777, true );
		file_put_contents( $this->base . '/taiwan/loop.gpx', '<gpx/>' );

		Functions\when( 'get_term_by' )->alias(
			static function ( string $field, string $value ): \WP_Term|false {
				if ( 'taiwan' !== strtolower( $value ) ) {
					return false;
				}

				return new \WP_Term( (object) array( 'slug' => 'taiwan' ) );
			}
		);
		Functions\when( 'get_locale' )->justReturn( 'en_AU' );
		Functions\when( 'get_option' )->justReturn( false );
		Functions\when( 'wp_enqueue_style' )->justReturn( null );
		Functions\when( 'wp_enqueue_script' )->justReturn( null );
		Functions\when( 'wp_enqueue_script_module' )->alias(
			function ( string $id ): void {
				$this->enqueued_modules[] = $id;
			}
		);
	}

	/**
	 * Removes the temporary folder.
	 */
	protected function tearDown(): void {
		unlink( $this->base . '/taiwan/loop.gpx' );
		rmdir( $this->base . '/taiwan' );
		rmdir( $this->base );
		parent::tearDown();
	}

	/**
	 * The shortcode under test.
	 *
	 * @param bool $is_editor Whether the visitor is an editor.
	 * @return GpxViewShortcode
	 */
	private function shortcode( bool $is_editor = false ): GpxViewShortcode {
		$counter = 0;

		return new GpxViewShortcode(
			new MapInspector(
				fn (): Library => new Library( $this->base, 'https://example.test/gpx' ),
				fn (): SiteSettings => $this->site ?? SiteSettings::defaults(),
				new Resolver()
			),
			new ViewerRenderer(),
			new Assets( '/plugins/sprocketry-routes/sprocketry-routes.php' ),
			static fn (): bool => $is_editor,
			static function () use ( &$counter ): string {
				++$counter;
				return 'spr-routes-viewer-' . $counter;
			}
		);
	}

	/**
	 * Registering adds the [gpx-view] shortcode.
	 */
	#[Test]
	public function it_registers_the_gpx_view_shortcode(): void {
		$shortcode = $this->shortcode();

		Functions\expect( 'add_shortcode' )->once()->with( 'gpx-view', array( $shortcode, 'render' ) );

		$shortcode->register();
	}

	/**
	 * An existing post's shortcode renders a viewer and enqueues the assets.
	 */
	#[Test]
	public function an_existing_shortcode_renders_a_viewer(): void {
		$html = $this->shortcode()->render(
			array(
				'category' => 'Taiwan',
				'gpx-file' => 'loop.gpx',
			)
		);

		self::assertStringContainsString( 'class="spr-routes-viewer" id="spr-routes-viewer-1"', $html );
		self::assertStringContainsString( 'href="https://example.test/gpx/taiwan/loop.gpx"', $html );
		self::assertStringContainsString( '"locale":"en-AU"', $html );
		self::assertStringNotContainsString( $this->base, $html );
		self::assertSame( array( Assets::MODULE_ID ), $this->enqueued_modules );
	}

	/**
	 * The site-wide settings, presets and enabled providers reach the viewer
	 * without editing the post (settings release criteria 3, 9 and 14).
	 */
	#[Test]
	public function site_settings_and_presets_reach_the_viewer(): void {
		$this->site = SiteSettings::defaults()
			->with_providers( Providers::builtins( array( 'opentopomap' => false ) ) )
			->with_display( array( 'color' => '#ff0000' ) )
			->with_presets( array( 'trip' => new Preset( 'trip', '', array( 'markers' => 'pins' ) ) ) );

		$plain  = $this->shortcode()->render(
			array(
				'category' => 'Taiwan',
				'gpx-file' => 'loop.gpx',
			)
		);
		$preset = $this->shortcode( true )->render(
			array(
				'category' => 'Taiwan',
				'gpx-file' => 'loop.gpx',
				'preset'   => 'trip',
				'tiles'    => 'opentopomap',
			)
		);

		self::assertStringContainsString( '"color":"#ff0000"', $plain );
		self::assertStringContainsString( '"markers":"dots"', $plain );
		self::assertStringNotContainsString( '"opentopomap"', $plain, 'Disabled providers are not offered.' );
		self::assertStringContainsString( '"markers":"pins"', $preset );
		self::assertStringContainsString( 'tiles=&quot;opentopomap&quot; is not valid', $preset );
	}

	/**
	 * Each viewer on a page gets its own id.
	 */
	#[Test]
	public function each_viewer_gets_a_unique_id(): void {
		$shortcode = $this->shortcode();
		$attrs     = array(
			'category' => 'Taiwan',
			'gpx-file' => 'loop.gpx',
		);

		self::assertStringContainsString( 'id="spr-routes-viewer-1"', $shortcode->render( $attrs ) );
		self::assertStringContainsString( 'id="spr-routes-viewer-2"', $shortcode->render( $attrs ) );
	}

	/**
	 * Attribute names are matched case-insensitively and unnamed values are ignored.
	 */
	#[Test]
	public function attributes_are_normalised(): void {
		$html = $this->shortcode( true )->render(
			array(
				'CATEGORY' => 'Taiwan',
				'gpx-file' => 'loop.gpx',
				0          => 'stray',
				'width'    => array( 'not scalar' ),
			)
		);

		self::assertStringContainsString( 'spr-routes-viewer__map', $html );
		self::assertStringNotContainsString( 'spr-routes-notice', $html );
	}

	/**
	 * Invalid optional attributes are reported to editors, not readers.
	 */
	#[Test]
	public function invalid_attributes_are_reported_to_editors_only(): void {
		$attrs = array(
			'category' => 'Taiwan',
			'gpx-file' => 'loop.gpx',
			'width'    => '99',
		);

		self::assertStringContainsString( 'width=&quot;99&quot;', $this->shortcode( true )->render( $attrs ) );
		self::assertStringNotContainsString( 'spr-routes-notice', $this->shortcode( false )->render( $attrs ) );
	}

	/**
	 * A missing file shows the unavailable box, with the reason for editors only.
	 */
	#[Test]
	public function a_missing_file_shows_the_unavailable_box(): void {
		$attrs = array(
			'category' => 'Taiwan',
			'gpx-file' => 'missing.gpx',
		);

		$for_reader = $this->shortcode( false )->render( $attrs );
		$for_editor = $this->shortcode( true )->render( $attrs );

		self::assertStringContainsString( Strings::unavailable(), $for_reader );
		self::assertStringNotContainsString( 'missing.gpx', $for_reader );
		self::assertStringContainsString( 'The file &quot;missing.gpx&quot; was not found', $for_editor );
	}

	/**
	 * Forms without a file show nothing to readers and explain to editors.
	 *
	 * @param mixed  $attributes Shortcode attributes.
	 * @param string $explains   Text expected in the editor notice.
	 */
	#[Test]
	#[DataProvider( 'forms_without_a_file' )]
	public function forms_without_a_file_explain_to_editors_only( mixed $attributes, string $explains ): void {
		self::assertSame( '', $this->shortcode( false )->render( $attributes ) );
		self::assertStringContainsString( $explains, $this->shortcode( true )->render( $attributes ) );
	}

	/**
	 * Shortcode forms with no file.
	 *
	 * @return array<string, array{mixed, string}>
	 */
	public static function forms_without_a_file(): array {
		return array(
			'bare (old track editor)' => array( '', 'old GPX Viewer track editor' ),
			'empty attributes'        => array( array(), 'old GPX Viewer track editor' ),
		);
	}

	/**
	 * List mode shows readers download links, and editors a notice too (upload release criteria 23, 24).
	 */
	#[Test]
	public function list_mode_shows_download_links(): void {
		$for_reader = $this->shortcode( false )->render( array( 'category' => 'Taiwan' ) );
		$for_editor = $this->shortcode( true )->render( array( 'category' => 'Taiwan' ) );

		self::assertSame(
			'<ul class="spr-routes-list"><li class="spr-routes-list__item"><a class="spr-routes-list__link" href="https://example.test/gpx/taiwan/loop.gpx" download="loop.gpx">loop</a></li></ul>',
			$for_reader
		);
		self::assertStringContainsString( 'replaced by the Trip overview map', $for_editor );
		self::assertStringContainsString( 'spr-routes-list__link', $for_editor );
		self::assertSame( array(), $this->enqueued_modules, 'List mode loads no scripts.' );
	}

	/**
	 * List mode for an unknown category shows readers nothing and explains to editors.
	 */
	#[Test]
	public function list_mode_for_an_unknown_category_explains_to_editors_only(): void {
		self::assertSame( '', $this->shortcode( false )->render( array( 'category' => 'Atlantis' ) ) );
		self::assertStringContainsString( 'There is no category called &quot;Atlantis&quot;.', $this->shortcode( true )->render( array( 'category' => 'Atlantis' ) ) );
	}

	/**
	 * A missing category with a file still shows the unavailable box.
	 */
	#[Test]
	public function a_file_without_a_category_is_unavailable(): void {
		$html = $this->shortcode( true )->render( array( 'gpx-file' => 'loop.gpx' ) );

		self::assertStringContainsString( 'The shortcode has no category attribute.', $html );
	}

	/**
	 * An unusual WordPress locale falls back to plain English number formatting.
	 */
	#[Test]
	public function an_unusual_locale_falls_back_to_english(): void {
		Functions\when( 'get_locale' )->justReturn( 'xx_<script>' );

		$html = $this->shortcode()->render(
			array(
				'category' => 'Taiwan',
				'gpx-file' => 'loop.gpx',
			)
		);

		self::assertStringContainsString( '"locale":"en"', $html );
	}

	/**
	 * Unused classes referenced for coverage metadata are loaded.
	 */
	#[Test]
	public function value_objects_are_usable(): void {
		self::assertSame( 'x', ( new Problem( 'x' ) )->message );
		self::assertSame( array(), ( new Resolved( array(), array() ) )->problems );
		self::assertSame( 'r', ( new LookupFailure( 'r', 'm' ) )->reason );
		self::assertSame( 1, ( new GpxFile( 'u', 'f', 't', 1 ) )->bytes );
		self::assertSame( Setting::TYPE_SWITCH, Setting::switch( 'k', true )->type );
	}
}
