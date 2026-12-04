<?php
/**
 * Tests for the shortcode reference on the GPX Files page.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Admin\ShortcodeReference;
use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;

/**
 * Verifies the reference against its acceptance criteria
 * (docs/features/shortcode-reference.md, section 4).
 */
#[CoversClass( ShortcodeReference::class )]
#[CoversClass( Labels::class )]
#[UsesClass( Preset::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
final class ShortcodeReferenceTest extends TestCase {

	/**
	 * Stubs the admin links.
	 */
	protected function setUp(): void {
		parent::setUp();
		Functions\when( 'admin_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-admin/' . $path );
	}

	/**
	 * Renders the reference.
	 *
	 * @param SiteSettings $site       Site-wide settings.
	 * @param bool         $can_manage Whether the user may change settings.
	 * @return string HTML.
	 */
	private static function render( SiteSettings $site, bool $can_manage = false ): string {
		ob_start();
		( new ShortcodeReference() )->render( $site, $can_manage );

		return (string) ob_get_clean();
	}

	/**
	 * The table row for an attribute.
	 *
	 * @param string $html HTML.
	 * @param string $key  Attribute.
	 * @return string The row's HTML.
	 */
	private static function row( string $html, string $key ): string {
		self::assertSame( 1, preg_match( '#<tr><th scope="row"><code>' . preg_quote( $key, '#' ) . '</code></th>(.*?)</tr>#s', $html, $match ), 'Row for ' . $key );

		return $match[1];
	}

	/**
	 * The section is closed until opened, and comes with its heading (criterion 1).
	 */
	#[Test]
	public function the_reference_is_a_closed_section(): void {
		$html = self::render( SiteSettings::defaults() );

		self::assertStringStartsWith( '<section class="spr-routes-admin__section spr-routes-admin__reference" aria-labelledby="spr-routes-reference-heading"><details><summary><h2 id="spr-routes-reference-heading">Shortcode reference</h2></summary>', $html );
		self::assertStringNotContainsString( '<details open', $html );
		self::assertStringEndsWith( '</details></section>', $html );
	}

	/**
	 * The three forms and the file attributes are explained, with the site's presets (criterion 2).
	 */
	#[Test]
	public function the_forms_and_file_attributes_are_explained(): void {
		$html = self::render( SiteSettings::defaults() );

		self::assertStringContainsString( '<code>[gpx-view category=&quot;Category&quot; gpx-file=&quot;file.gpx&quot;]</code>', $html );
		self::assertStringContainsString( '<code>[gpx-view category=&quot;Category&quot;]</code></th><td>A trip overview:', $html );
		self::assertStringContainsString( '<code>[gpx-view]</code></th><td>Nothing for readers.', $html );
		self::assertStringContainsString( 'Required. The category', self::row( $html, 'category' ) );
		self::assertStringContainsString( 'including .gpx', self::row( $html, 'gpx-file' ) );
		self::assertStringContainsString( 'This site has no presets yet.', self::row( $html, 'preset' ) );

		$with_presets = self::render(
			SiteSettings::defaults()->with_presets(
				array(
					'trip'  => new Preset( 'trip', 'Touring <b>days</b>', array( 'color' => '#0000ff' ) ),
					'plain' => new Preset( 'plain', '', array() ),
				)
			)
		);

		// Preset text is shown as text, never as markup (criterion 5).
		self::assertStringContainsString( 'Presets on this site: trip (Touring &lt;b&gt;days&lt;/b&gt;), plain.', self::row( $with_presets, 'preset' ) );
	}

	/**
	 * Every display option in the settings definition is listed with its purpose,
	 * allowed values, built-in default and the site's value (criterion 3).
	 */
	#[Test]
	public function every_display_option_is_listed_from_the_settings_definition(): void {
		$site = SiteSettings::defaults()->with_display(
			array(
				'width' => 8,
				'chart' => false,
			)
		);
		$html = self::render( $site );

		foreach ( $site->schema() as $key => $setting ) {
			$cells = self::row( $html, $key );

			self::assertNotSame( '', Labels::purpose( $key ), 'Purpose of ' . $key );
			// SR-11: every setting has its own label, and every choice its own
			// wording (map providers are named by the provider list).
			self::assertNotSame( $key, Labels::label( $key ), 'Label of ' . $key );

			foreach ( 'tiles' === $key ? array() : $setting->choices as $choice ) {
				self::assertNotSame( $choice, Labels::value_label( $site, $setting, $choice ), 'Wording of ' . $key . ' ' . $choice );
			}
			self::assertStringContainsString( '<td>' . esc_html( Labels::purpose( $key ) ) . '</td>', $cells );
			self::assertMatchesRegularExpression(
				'#<td><code>' . preg_quote( Labels::as_text( $setting->default_value ), '#' ) . '</code></td><td><code>' . preg_quote( Labels::as_text( $site->value( $key ) ), '#' ) . '</code></td>$#',
				$cells,
				'Default and current value of ' . $key
			);
		}

		self::assertStringContainsString( '<td>a whole number from 1 to 20</td><td><code>5</code></td><td><code>8</code></td>', self::row( $html, 'width' ) );
		self::assertStringContainsString( '<td>yes or no</td><td><code>yes</code></td><td><code>no</code></td>', self::row( $html, 'chart' ) );
		self::assertStringContainsString( '<td>a colour such as #8b008b</td>', self::row( $html, 'color' ) );
		self::assertStringContainsString( 'km (Kilometres), mi (Miles)', self::row( $html, 'distance-unit' ) );
		self::assertStringContainsString( 'modifier (Ctrl + scroll to zoom, two fingers to move (recommended)), direct', self::row( $html, 'scroll' ) );
		self::assertStringContainsString( 'osm (OpenStreetMap)', self::row( $html, 'tiles' ) );
		self::assertStringContainsString( 'No effect on a trip overview', self::row( $html, 'color' ) );
		self::assertStringContainsString( '<code>[gpx-view category=&quot;Taiwan 2026&quot; gpx-file=&quot;day-1.gpx&quot; map-height=&quot;500&quot; distance-unit=&quot;mi&quot; chart=&quot;no&quot;]</code>', $html );
	}

	/**
	 * Only enabled map providers are offered.
	 */
	#[Test]
	public function only_enabled_providers_are_listed(): void {
		$disabled = array_map(
			static fn ( Provider $provider ): Provider => 'osm' === $provider->key ? $provider : $provider->with_enabled( false ),
			SiteSettings::defaults()->providers
		);

		$tiles = self::row( self::render( SiteSettings::defaults()->with_providers( $disabled ) ), 'tiles' );

		self::assertStringContainsString( 'osm (OpenStreetMap)', $tiles );
		self::assertStringNotContainsString( 'cyclosm', $tiles );
	}

	/**
	 * The order of the layers, mistakes and the links are explained; only
	 * administrators get the settings link (criterion 4).
	 */
	#[Test]
	public function the_rules_and_links_are_explained(): void {
		$editor = self::render( SiteSettings::defaults() );
		$admin  = self::render( SiteSettings::defaults(), true );

		self::assertStringContainsString( 'built-in default, site-wide setting, preset, shortcode.', $editor );
		self::assertStringContainsString( 'is ignored and the setting below it is used', $editor );
		self::assertStringContainsString( '<a href="https://example.test/wp-admin/admin.php?page=sprocketry-routes-check">Shortcode check lists every problem on the site.</a>', $editor );
		self::assertStringNotContainsString( 'options-general.php', $editor );
		self::assertStringContainsString( '<a href="https://example.test/wp-admin/options-general.php?page=sprocketry-routes">Change the site-wide settings and presets.</a>', $admin );
	}

	/**
	 * Labels for settings the wording doesn't know fall back safely.
	 */
	#[Test]
	public function unknown_settings_have_plain_labels(): void {
		self::assertSame( 'mystery', Labels::label( 'mystery' ) );
		self::assertSame( '', Labels::purpose( 'mystery' ) );
		self::assertSame( 'Track colour', Labels::label( 'color' ) );
		self::assertSame( 'yes', Labels::as_text( true ) );
		self::assertSame( '7', Labels::as_text( 7 ) );
	}
}
