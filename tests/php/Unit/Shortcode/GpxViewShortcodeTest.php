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
use Sprocketry\Routes\Shortcode\RidePosts;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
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
#[UsesClass( RidePosts::class )]
#[UsesClass( ShortcodeParser::class )]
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
	 * Published posts the Trip overview's post finder sees.
	 *
	 * @var list<array{id: int, title: string, url: string, content: string}>
	 */
	private array $posts = array();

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
				if ( ! in_array( strtolower( $value ), array( 'taiwan', 'empty', 'big' ), true ) ) {
					return false;
				}

				return new \WP_Term( (object) array( 'slug' => strtolower( $value ) ) );
			}
		);
		Functions\when( 'get_locale' )->justReturn( 'en_AU' );
		Functions\when( 'get_the_ID' )->justReturn( 7 );
		self::stub_shortcode_parser();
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
		$library = fn (): Library => new Library( $this->base, 'https://example.test/gpx' );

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
			},
			fn (): RidePosts => new RidePosts( fn (): array => $this->posts, $library )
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
	 * A category without a file shows the Trip overview map, with the
	 * viewer's scripts, and each ride's post (trip overview criteria 1, 9).
	 */
	#[Test]
	public function a_category_without_a_file_shows_the_trip_overview(): void {
		$this->posts = array(
			array(
				'id'      => 5,
				'title'   => 'The loop',
				'url'     => 'https://example.test/loop/',
				'content' => '[gpx-view category="Taiwan" gpx-file="loop.gpx"]',
			),
		);

		$for_reader = $this->shortcode( false )->render( array( 'category' => 'Taiwan' ) );
		$for_editor = $this->shortcode( true )->render( array( 'category' => 'Taiwan' ) );

		self::assertStringStartsWith( '<div class="spr-routes-viewer spr-routes-overview" id="spr-routes-viewer-1"', $for_reader );
		self::assertStringContainsString( '<span class="spr-routes-overview__name" id="spr-routes-viewer-1-ride-1">loop</span>', $for_reader );
		self::assertStringContainsString( '<a class="spr-routes-overview__post" href="https://example.test/loop/">The loop</a>', $for_reader );
		self::assertStringNotContainsString( 'spr-routes-notice', $for_editor, 'Nothing to tell editors.' );
		self::assertSame( array( Assets::MODULE_ID, Assets::MODULE_ID ), $this->enqueued_modules );
	}

	/**
	 * The overview's own post is never linked (trip overview section 4).
	 */
	#[Test]
	public function the_overviews_own_post_is_not_linked(): void {
		$this->posts = array(
			array(
				'id'      => 7,
				'title'   => 'This trip',
				'url'     => 'https://example.test/trip/',
				'content' => '[gpx-view category="Taiwan"] [gpx-view category="Taiwan" gpx-file="loop.gpx"]',
			),
		);

		self::assertStringNotContainsString( 'spr-routes-overview__post', $this->shortcode()->render( array( 'category' => 'Taiwan' ) ) );
	}

	/**
	 * The colour attribute and invalid overrides are reported to editors,
	 * and readers still see the overview (trip overview criterion 11).
	 */
	#[Test]
	public function overview_problems_are_reported_to_editors_only(): void {
		$attributes = array(
			'category'   => 'Taiwan',
			'color'      => '#ff0000',
			'map-height' => '5',
		);
		$for_reader = $this->shortcode( false )->render( $attributes );
		$for_editor = $this->shortcode( true )->render( $attributes );

		self::assertStringNotContainsString( 'spr-routes-notice', $for_reader );
		self::assertStringContainsString( 'spr-routes-overview__list', $for_reader );
		self::assertStringContainsString( 'The color attribute has no effect on a trip overview', $for_editor );
		self::assertStringContainsString( 'map-height', $for_editor );
		self::assertStringContainsString( '--spr-routes-map-height:400px', $for_reader, 'An invalid override falls back.' );
	}

	/**
	 * An empty category shows readers nothing and tells editors why, and
	 * loads no scripts (trip overview criterion 13).
	 */
	#[Test]
	public function an_empty_category_shows_readers_nothing(): void {
		self::assertSame( '', $this->shortcode( false )->render( array( 'category' => 'Empty' ) ) );
		self::assertStringContainsString( 'This category has no GPX files yet', $this->shortcode( true )->render( array( 'category' => 'Empty' ) ) );
		self::assertSame( array(), $this->enqueued_modules );
	}

	/**
	 * At most 100 rides are shown, and editors are told (trip overview criterion 13).
	 */
	#[Test]
	public function an_overview_shows_at_most_100_rides(): void {
		mkdir( $this->base . '/big' );

		try {
			for ( $ride = 1; $ride <= 101; $ride++ ) {
				file_put_contents( sprintf( '%s/big/ride-%03d.gpx', $this->base, $ride ), '<gpx/>' );
			}

			$for_reader = $this->shortcode( false )->render( array( 'category' => 'Big' ) );
			$for_editor = $this->shortcode( true )->render( array( 'category' => 'Big' ) );

			self::assertSame( 100, substr_count( $for_reader, 'class="spr-routes-overview__ride ' ) );
			self::assertStringContainsString( 'ride-100', $for_reader );
			self::assertStringNotContainsString( 'ride-101', $for_reader );
			self::assertStringContainsString( 'This category has 101 GPX files. A trip overview shows at most 100, so only the first 100 are shown.', $for_editor );
		} finally {
			foreach ( (array) glob( $this->base . '/big/*.gpx' ) as $file ) {
				unlink( (string) $file );
			}

			rmdir( $this->base . '/big' );
		}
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
