<?php
/**
 * Tests for the viewer's HTML.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Rendering;

use PHPUnit\Framework\Attributes\CoversClass;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Settings\Setting;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Rendering\ViewerRenderer;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\Resolver;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Settings\FieldRules;

/**
 * Verifies structure, escaping, the JSON configuration and editor-only notices.
 */
#[CoversClass( ViewerRenderer::class )]
#[CoversClass( Strings::class )]
#[UsesClass( GpxFile::class )]
#[UsesClass( Resolved::class )]
#[UsesClass( Resolver::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( Providers::class )]
#[UsesClass( Provider::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( FieldRules::class )]
final class ViewerRendererTest extends TestCase {

	/**
	 * Settings resolved from the given attributes.
	 *
	 * @param array<string, string> $attributes Shortcode attributes.
	 * @return Resolved
	 */
	private static function settings( array $attributes = array() ): Resolved {
		return ( new Resolver() )->resolve( SiteSettings::defaults(), $attributes );
	}

	/**
	 * The built-in providers as the browser receives them.
	 *
	 * @return array<string, array{label: string, url: string, attribution: string, maxZoom: int}>
	 */
	private static function tiles(): array {
		$tiles = array();

		foreach ( Providers::builtins() as $provider ) {
			$tiles[ $provider->key ] = $provider->for_browser();
		}

		return $tiles;
	}

	/**
	 * A sample file.
	 *
	 * @param string $title Display title.
	 * @return GpxFile
	 */
	private static function file( string $title = '2026-04-23_Kenting_Loop' ): GpxFile {
		return new GpxFile( 'https://example.test/gpx/taiwan/' . rawurlencode( $title ) . '.gpx', $title . '.gpx', $title, 1234 );
	}

	/**
	 * Decodes the JSON configuration block from rendered HTML.
	 *
	 * @param string $html Rendered viewer.
	 * @return array<mixed>
	 */
	private static function config( string $html ): array {
		self::assertSame( 1, preg_match( '#<script type="application/json" class="spr-routes-viewer__config">(.*?)</script>#s', $html, $match ) );
		$config = json_decode( $match[1], true, 512, JSON_THROW_ON_ERROR );
		self::assertIsArray( $config );

		return $config;
	}

	/**
	 * Maps and overviews fetch a file with its modification time added, so a
	 * replaced file is never shown from the browser's cache; the download
	 * links stay plain (security review SR-25).
	 */
	#[Test]
	public function file_requests_carry_the_modification_time(): void {
		$file  = new GpxFile( 'https://example.test/gpx/taiwan/day.gpx', 'day.gpx', 'day', 1234, 1767225600 );
		$plain = self::file();
		$map   = ( new ViewerRenderer() )->render( $file, self::settings(), self::tiles(), 'm', false, array(), 'en-AU' );
		$trip  = ( new ViewerRenderer() )->render_overview( array( $file, $plain ), array(), self::settings(), self::tiles(), 'o', false, array(), 'en-AU' );

		self::assertSame( 'https://example.test/gpx/taiwan/day.gpx?v=1767225600', self::array_at( self::config( $map ), 'file' )['url'] ?? null );
		self::assertStringContainsString( 'href="https://example.test/gpx/taiwan/day.gpx" download', $map );
		self::assertSame(
			array( 'https://example.test/gpx/taiwan/day.gpx?v=1767225600', $plain->url ),
			array_column( self::array_at( self::config( $trip ), 'rides' ), 'url' )
		);
		self::assertStringContainsString( 'href="https://example.test/gpx/taiwan/day.gpx" download', $trip );
	}

	/**
	 * A default viewer has the map, header, chart, statistics and configuration.
	 */
	#[Test]
	public function it_renders_every_part_of_a_default_viewer(): void {
		$html = ( new ViewerRenderer() )->render( self::file(), self::settings(), self::tiles(), 'spr-routes-viewer-1', false, array(), 'en-AU' );

		self::assertStringStartsWith( '<div class="spr-routes-viewer" id="spr-routes-viewer-1" style="--spr-routes-map-height:400px;--spr-routes-track-color:#8b008b;--spr-routes-track-width:5px">', $html );
		self::assertStringContainsString( '<div class="spr-routes-viewer__map"></div>', $html );
		self::assertStringContainsString( '<span class="spr-routes-viewer__title">2026-04-23_Kenting_Loop</span>', $html );
		self::assertStringContainsString( '<a class="spr-routes-viewer__download" href="https://example.test/gpx/taiwan/2026-04-23_Kenting_Loop.gpx" download="2026-04-23_Kenting_Loop.gpx">Download GPX</a>', $html );
		self::assertStringContainsString( '<div class="spr-routes-viewer__chart"></div>', $html );

		foreach ( array( 'name', 'distance', 'min-elevation', 'max-elevation', 'gain', 'loss', 'duration' ) as $stat ) {
			self::assertStringContainsString( 'data-stat="' . $stat . '"', $html );
		}

		self::assertStringContainsString( '<th scope="row">Elevation gain</th>', $html );
		self::assertStringEndsWith( '</script></div>', $html );
	}

	/**
	 * The configuration carries the resolved settings, file, locale and strings.
	 */
	#[Test]
	public function it_passes_settings_to_the_browser_as_json(): void {
		$html = ( new ViewerRenderer() )->render(
			self::file(),
			self::settings(
				array(
					'color'         => '#ABC',
					'distance-unit' => 'mi',
					'map-height'    => '300',
					'markers'       => 'pins',
					'scroll'        => 'direct',
				)
			),
			self::tiles(),
			'spr-routes-viewer-2',
			true,
			array(),
			'en-AU'
		);

		$config = self::config( $html );

		self::assertSame(
			array(
				'color'            => '#abc',
				'width'            => 5,
				'mapHeight'        => 300,
				'tiles'            => 'osm',
				'distanceUnit'     => 'mi',
				'elevationUnit'    => 'm',
				'minElevationSpan' => 10,
				'chart'            => true,
				'stats'            => true,
				'download'         => true,
				'markers'          => 'pins',
				'scroll'           => 'direct',
				'gradient'         => false,
				'gradientTrack'    => false,
				'distanceMarkers'  => true,
				'arrows'           => true,
				'unitSwitch'       => true,
			),
			self::at( $config, 'settings' )
		);

		// Every setting in the definition reaches the browser, under its
		// camel-case name, so a new setting can't be left out silently (SR-11).
		$names = array_map(
			static fn ( string $key ): string => lcfirst( str_replace( ' ', '', ucwords( str_replace( '-', ' ', $key ) ) ) ),
			array_keys( Schema::settings() )
		);
		self::assertEqualsCanonicalizing( $names, array_keys( self::array_at( $config, 'settings' ) ) );
		self::assertSame(
			array(
				'url'   => 'https://example.test/gpx/taiwan/2026-04-23_Kenting_Loop.gpx',
				'title' => '2026-04-23_Kenting_Loop',
			),
			self::at( $config, 'file' )
		);
		self::assertSame( 'en-AU', self::at( $config, 'locale' ) );
		self::assertTrue( self::at( $config, 'isEditor' ) );
		self::assertSame( self::tiles(), self::at( $config, 'tiles' ) );
		// The strings travel once per page, as the module's data (SR-31).
		self::assertArrayNotHasKey( 'strings', $config );
		self::assertStringContainsString( '--spr-routes-map-height:300px', $html );
	}

	/**
	 * Switching parts off removes only those parts.
	 */
	#[Test]
	public function switched_off_parts_are_not_rendered(): void {
		$html = ( new ViewerRenderer() )->render(
			self::file(),
			self::settings(
				array(
					'chart'    => 'no',
					'stats'    => 'no',
					'download' => 'no',
				)
			),
			self::tiles(),
			'spr-routes-viewer-3',
			false,
			array(),
			'en'
		);

		self::assertStringNotContainsString( 'spr-routes-viewer__chart', $html );
		self::assertStringNotContainsString( 'spr-routes-viewer__stats', $html );
		self::assertStringNotContainsString( 'spr-routes-viewer__download', $html );
		self::assertStringContainsString( 'spr-routes-viewer__map', $html );
		self::assertStringContainsString( 'spr-routes-viewer__title', $html );
	}

	/**
	 * Hostile titles cannot break out of the HTML or the JSON block.
	 */
	#[Test]
	public function hostile_text_is_escaped_in_html_and_json(): void {
		$title = '</script><script>alert(1)</script>&"\'';
		$html  = ( new ViewerRenderer() )->render( self::file( $title ), self::settings(), self::tiles(), 'id', false, array(), 'en' );

		self::assertStringNotContainsString( '<script>alert', $html );
		self::assertSame( 1, substr_count( $html, '</script>' ) );
		self::assertSame( $title, self::at( self::array_at( self::config( $html ), 'file' ), 'title' ) );
	}

	/**
	 * Editor notices appear for editors only, escaped.
	 */
	#[Test]
	public function notices_are_shown_to_editors_only(): void {
		$renderer = new ViewerRenderer();
		$notices  = array( 'Width <b>99</b> is not valid.' );

		$for_editor = $renderer->render( self::file(), self::settings(), self::tiles(), 'id', true, $notices, 'en' );
		$for_reader = $renderer->render( self::file(), self::settings(), self::tiles(), 'id', false, $notices, 'en' );

		self::assertStringContainsString( '<div class="spr-routes-notice" role="note"><p class="spr-routes-notice__title">Sprocketry Routes: visible to editors only</p>', $for_editor );
		self::assertStringContainsString( '<li>Width &lt;b&gt;99&lt;/b&gt; is not valid.</li>', $for_editor );
		self::assertStringNotContainsString( 'spr-routes-notice', $for_reader );
	}

	/**
	 * No notices means no notice block, even for editors.
	 */
	#[Test]
	public function an_empty_notice_list_renders_nothing(): void {
		self::assertSame( '', ( new ViewerRenderer() )->notices( true, array() ) );
	}

	/**
	 * The unavailable box shows the reader message, plus the reason for editors.
	 */
	#[Test]
	public function the_unavailable_box_explains_only_to_editors(): void {
		$renderer = new ViewerRenderer();

		$for_reader = $renderer->render_unavailable( false, array( 'There is no category called "X".' ) );
		$for_editor = $renderer->render_unavailable( true, array( 'There is no category called "X".' ) );

		self::assertSame(
			'<div class="spr-routes-viewer spr-routes-viewer--unavailable"><p class="spr-routes-viewer__message">This route map is unavailable.</p></div>',
			$for_reader
		);
		self::assertStringContainsString( 'There is no category called &quot;X&quot;.', $for_editor );
	}

	/**
	 * A trip overview has the map, the list of rides with numbers, colours,
	 * post and download links, the picked-ride panel and its configuration
	 * (trip overview criteria 1, 2, 3, 9, 10).
	 */
	#[Test]
	public function a_trip_overview_lists_every_ride_and_works_without_scripts(): void {
		$files = array( self::file( '2026-04-23_a_Morning' ), self::file( '2026-04-23_b_Afternoon' ) );
		$html  = ( new ViewerRenderer() )->render_overview(
			$files,
			array(
				$files[0]->url => array(
					'url'   => 'https://example.test/morning/',
					'title' => 'A <b>bold</b> morning',
				),
			),
			self::settings(),
			self::tiles(),
			'spr-routes-viewer-3',
			false,
			array( 'Editors only' ),
			'en-AU'
		);

		self::assertStringStartsWith( '<div class="spr-routes-viewer spr-routes-overview" id="spr-routes-viewer-3" style="--spr-routes-map-height:400px;--spr-routes-track-width:5px">', $html );
		self::assertStringNotContainsString( 'Editors only', $html );
		self::assertStringContainsString( '<div class="spr-routes-overview__layout"><div class="spr-routes-viewer__map"></div><div class="spr-routes-overview__rides"><ol class="spr-routes-overview__list">', $html );
		self::assertStringContainsString(
			'<li class="spr-routes-overview__ride spr-routes-ride--1" data-ride="0"><span class="spr-routes-overview__number">1</span> <span class="spr-routes-overview__name" id="spr-routes-viewer-3-ride-1">2026-04-23_a_Morning</span><span class="spr-routes-overview__figures"></span>'
			. '<a class="spr-routes-overview__post" href="https://example.test/morning/">A &lt;b&gt;bold&lt;/b&gt; morning</a>'
			. '<a class="spr-routes-overview__download" href="https://example.test/gpx/taiwan/2026-04-23_a_Morning.gpx" download="2026-04-23_a_Morning.gpx" aria-describedby="spr-routes-viewer-3-ride-1">Download GPX</a></li>',
			$html
		);
		// The second ride has no post, so no post link.
		self::assertSame( 1, preg_match( '#data-ride="1">.*?</li>#', $html, $row ) );
		self::assertStringNotContainsString( 'spr-routes-overview__post', $row[0] );
		self::assertStringContainsString( 'spr-routes-ride--2', $html );
		self::assertStringContainsString( '<div class="spr-routes-overview__picked" hidden><div class="spr-routes-viewer__header"><span class="spr-routes-viewer__title"></span></div><div class="spr-routes-viewer__chart"></div><table class="spr-routes-viewer__stats">', $html );
		self::assertStringEndsWith( '</script></div>', $html );

		$config = self::config( $html );

		self::assertSame(
			array(
				array(
					'url'   => $files[0]->url,
					'title' => '2026-04-23_a_Morning',
				),
				array(
					'url'   => $files[1]->url,
					'title' => '2026-04-23_b_Afternoon',
				),
			),
			self::array_at( $config, 'rides' )
		);
		self::assertArrayNotHasKey( 'file', $config );
		self::assertSame( 'km', self::array_at( $config, 'settings' )['distanceUnit'] ?? null );
		self::assertArrayNotHasKey( 'strings', $config );
	}

	/**
	 * Ride colours repeat after eight; switched-off parts are left out, and
	 * notices are shown to editors only (trip overview criteria 1, 11).
	 */
	#[Test]
	public function trip_overview_colours_repeat_and_follow_the_settings(): void {
		$files = array();

		for ( $ride = 1; $ride <= 9; $ride++ ) {
			$files[] = self::file( 'ride-' . $ride );
		}

		$html = ( new ViewerRenderer() )->render_overview(
			$files,
			array(),
			self::settings(
				array(
					'download' => 'no',
					'chart'    => 'no',
					'stats'    => 'no',
				)
			),
			self::tiles(),
			'o',
			true,
			array( 'A <note>' ),
			'en-AU'
		);

		self::assertStringContainsString( 'spr-routes-ride--8" data-ride="7"', $html );
		self::assertStringContainsString( 'spr-routes-ride--1" data-ride="8"><span class="spr-routes-overview__number">9</span>', $html );
		self::assertStringNotContainsString( 'spr-routes-overview__download', $html );
		self::assertStringNotContainsString( 'spr-routes-viewer__chart', $html );
		self::assertStringNotContainsString( 'spr-routes-viewer__stats', $html );
		self::assertStringContainsString( '<li>A &lt;note&gt;</li>', $html );
	}

	/**
	 * Every admin string is present, and the admin strings include the browser strings.
	 */
	#[Test]
	public function every_admin_string_is_present(): void {
		$strings = Strings::for_admin();

		foreach ( $strings as $key => $text ) {
			self::assertNotSame( '', $text, $key );
		}

		self::assertSame( Strings::for_browser(), array_intersect_key( $strings, Strings::for_browser() ) );
	}

	/**
	 * Every browser string is a non-empty translated string.
	 */
	#[Test]
	public function every_browser_string_is_present(): void {
		foreach ( Strings::for_browser() as $key => $text ) {
			self::assertNotSame( '', $text, $key );
		}

		self::assertSame( '{distance} · {elevation}', self::at( Strings::for_browser(), 'readout' ) );
	}

	/**
	 * The chart's zoom controls and messages are translatable (drag to zoom, criterion 16).
	 */
	#[Test]
	public function the_zoom_strings_are_translatable(): void {
		$strings = Strings::for_browser();

		self::assertSame( 'Zoom in on the chart', self::at( $strings, 'chartZoomIn' ) );
		self::assertSame( 'Zoom out on the chart', self::at( $strings, 'chartZoomOut' ) );
		self::assertSame( 'Whole route', self::at( $strings, 'wholeRoute' ) );
		self::assertSame( 'Show the whole route on the chart and map', self::at( $strings, 'wholeRouteHint' ) );
		self::assertSame( 'Section: {distance} · +{gain} · −{loss}', self::at( $strings, 'sectionFigures' ) );
		self::assertSame( '{from} – {to}', self::at( $strings, 'dragRange' ) );
		self::assertSame( 'Showing {from} to {to} of {total}.', self::at( $strings, 'zoomShowing' ) );
		self::assertSame( 'Showing the whole route.', self::at( $strings, 'zoomWhole' ) );
	}
}
