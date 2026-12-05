<?php
/**
 * Tests for the settings page.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use Brain\Monkey\Functions;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Admin\SettingsForms;
use Sprocketry\Routes\Admin\SettingsHandler;
use Sprocketry\Routes\Admin\SettingsPage;
use Sprocketry\Routes\Admin\SettingsResult;
use Sprocketry\Routes\Assets;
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
 * Access, sections, results, confirmations, notices and accessibility of the
 * settings page (settings release criteria 1, 11, 18, 20, 22 and 24).
 */
#[CoversClass( SettingsPage::class )]
#[UsesClass( Labels::class )]
#[CoversClass( SettingsForms::class )]
#[UsesClass( SettingsHandler::class )]
#[UsesClass( SettingsResult::class )]
#[UsesClass( Assets::class )]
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
final class SettingsPageTest extends TestCase {

	/**
	 * HTTP status passed to wp_die(), if it was called.
	 *
	 * @var int|null
	 */
	private ?int $died = null;

	/**
	 * Stored settings option.
	 *
	 * @var mixed
	 */
	private mixed $stored = false;

	/**
	 * GPX Viewer's option.
	 *
	 * @var mixed
	 */
	private mixed $old = false;

	/**
	 * When GPX Viewer's settings were imported, as stored.
	 *
	 * @var mixed
	 */
	private mixed $imported = false;

	/**
	 * The remembered result of the last submission.
	 *
	 * @var mixed
	 */
	private mixed $transient = false;

	/**
	 * Stubs WordPress for an administrator.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_kses();

		Functions\when( 'current_user_can' )->alias( static fn ( string $capability ): bool => 'manage_options' === $capability );
		Functions\when( 'get_option' )->alias(
			fn ( string $name ): mixed => match ( $name ) {
				'sprocketry_routes_settings' => $this->stored,
				'gpx_viewer_options'         => $this->old,
				'sprocketry_routes_gpx_viewer_imported' => $this->imported,
				'date_format'                => 'j F Y',
				default                      => false,
			}
		);
		Functions\when( 'wp_date' )->alias( static fn ( string $format, int $time ): string => gmdate( $format, $time ) );
		Functions\when( 'get_transient' )->alias( fn (): mixed => $this->transient );
		Functions\when( 'delete_transient' )->justReturn( true );
		Functions\when( 'get_current_user_id' )->justReturn( 5 );
		Functions\when( 'admin_url' )->alias( static fn ( string $path ): string => 'https://example.test/wp-admin/' . $path );
		Functions\when( 'get_edit_post_link' )->alias( static fn ( int $id ): string => 'https://example.test/wp-admin/post.php?post=' . $id . '&action=edit' );
		Functions\when( 'wp_nonce_field' )->alias(
			static function ( string $action ): void {
				echo '<input type="hidden" name="_wpnonce" value="nonce-' . esc_attr( $action ) . '">';
			}
		);
		Functions\when( 'submit_button' )->alias(
			static function ( string $text, string $type ): void {
				echo '<button type="submit" class="button ' . esc_attr( $type ) . '">' . esc_html( $text ) . '</button>';
			}
		);
		Functions\when( 'checked' )->alias( static fn ( string|bool $a, string|bool $b ): string => (string) $a === (string) $b ? ' checked=\'checked\'' : '' );
		Functions\when( 'selected' )->alias( static fn ( string $a, string $b ): string => $a === $b ? ' selected=\'selected\'' : '' );
		Functions\when( 'wp_die' )->alias(
			function ( string $message, int $status ): never {
				$this->died = $status;
				throw new \RuntimeException( esc_html( $message ) );
			}
		);
	}

	/**
	 * The page under test.
	 *
	 * @return SettingsPage
	 */
	private static function page(): SettingsPage {
		return new SettingsPage( new Store(), new SettingsForms(), new Assets( '/p/sprocketry-routes.php' ) );
	}

	/**
	 * Renders the page.
	 *
	 * @return string HTML.
	 */
	private static function render(): string {
		ob_start();

		try {
			self::page()->render();
		} finally {
			$html = (string) ob_get_clean();
		}

		return $html;
	}

	/**
	 * Settings with an added keyed provider and a preset.
	 *
	 * @return SiteSettings
	 */
	private static function site(): SiteSettings {
		return SiteSettings::defaults()
			->with_providers(
				array_merge(
					Providers::builtins(),
					array( new Provider( 'thunderforest', 'OpenCycleMap', 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}', 'Thunderforest', 22, 'secretkey1234', true, false ) )
				)
			)
			->with_display( array( 'chart' => false ) )
			->with_presets(
				array(
					'trip' => new Preset(
						'trip',
						'Touring <b>',
						array(
							'width' => 8,
							'stats' => false,
						)
					),
				)
			);
	}

	/**
	 * The page sits under Settings and needs manage_options (criterion 1).
	 */
	#[Test]
	public function the_menu_item_needs_manage_options(): void {
		Functions\expect( 'add_options_page' )
			->once()
			->with( 'Sprocketry Routes', 'Sprocketry Routes', 'manage_options', 'sprocketry-routes', \Mockery::type( 'array' ) )
			->andReturn( 'settings_page_sprocketry-routes' );
		Functions\expect( 'wp_enqueue_style' )->once()->with( 'sprocketry-routes-admin' );
		Functions\expect( 'wp_enqueue_script_module' )->once()->with( 'sprocketry-routes-settings' );

		$page = self::page();
		$page->enqueue( 'settings_page_sprocketry-routes' );
		$page->add_menu();
		$page->enqueue( 'toplevel_page_other' );
		$page->enqueue( 'settings_page_sprocketry-routes' );
	}

	/**
	 * A refused menu registration leaves assets unloaded.
	 */
	#[Test]
	public function no_assets_load_when_the_menu_is_refused(): void {
		Functions\when( 'add_options_page' )->justReturn( false );
		Functions\expect( 'wp_enqueue_script_module' )->never();

		$page = self::page();
		$page->add_menu();
		$page->enqueue( '' );
	}

	/**
	 * Users without manage_options are refused (criterion 1).
	 */
	#[Test]
	public function editors_are_refused(): void {
		Functions\when( 'current_user_can' )->justReturn( false );

		try {
			self::render();
			self::fail( 'The page was shown.' );
		} catch ( \RuntimeException $refused ) {
			self::assertSame( 'Sorry, you are not allowed to change these settings.', $refused->getMessage() );
			self::assertSame( 403, $this->died );
		}
	}

	/**
	 * The page has sections A–D with one labelled control per setting and
	 * the built-in defaults; E appears only while GPX Viewer's settings exist (criteria 18 and 24).
	 */
	#[Test]
	public function the_page_has_its_sections_and_labelled_controls(): void {
		$this->stored = Store::to_stored( self::site() );
		$html         = self::render();

		foreach ( array( 'display', 'tolerances', 'providers', 'presets' ) as $section ) {
			self::assertStringContainsString( 'id="spr-routes-' . $section . '"', $html );
		}

		self::assertStringNotContainsString( 'id="spr-routes-import"', $html );
		self::assertStringNotContainsString( 'notice-success', $html );

		preg_match_all( '/<(?:input|select)[^>]*\sid="([^"]+)"/', $html, $controls );
		self::assertGreaterThan( 30, count( $controls[1] ) );

		foreach ( $controls[1] as $id ) {
			$labelled = str_contains( $html, 'for="' . $id . '"' ) || 1 === preg_match( '/id="' . preg_quote( $id, '/' ) . '"[^>]*aria-label=/', $html );
			self::assertTrue( $labelled, "Control {$id} has a label." );
		}

		self::assertStringContainsString( 'Built-in default: #8b008b', $html );
		self::assertStringContainsString( 'Built-in default: Ctrl + scroll to zoom, two fingers to move (recommended)', $html );
		self::assertStringContainsString( 'id="spr-routes-display-chart" name="chart" value="1"', $html, 'Chart is off site-wide, so its box is not ticked.' );
		self::assertStringNotContainsString( 'id="spr-routes-display-chart" name="chart" value="1" checked', $html );
		self::assertStringContainsString( 'value="nonce-sprocketry_routes_settings_display"', $html );
		self::assertStringContainsString( '<option value="thunderforest">OpenCycleMap</option>', $html );
	}

	/**
	 * An added provider shows its key masked, never in full (criterion 11).
	 */
	#[Test]
	public function an_api_key_is_shown_masked(): void {
		$this->stored = Store::to_stored( self::site() );
		$html         = self::render();

		self::assertStringContainsString( 'Saved key: ••••••234. Leave blank to keep it.', $html );
		self::assertStringNotContainsString( 'secretkey', $html );
		self::assertStringContainsString( 'name="remove-api-key"', $html );
		self::assertStringContainsString( 'Restrict it to your blog', $html );
		self::assertStringContainsString( 'Delete OpenCycleMap', $html );
		self::assertStringNotContainsString( 'Edit OpenStreetMap', $html, 'Built-in providers cannot be edited.' );
	}

	/**
	 * Presets offer "use the site-wide setting" and show the current site-wide value.
	 */
	#[Test]
	public function presets_can_inherit_each_option(): void {
		$this->stored = Store::to_stored( self::site() );
		$html         = self::render();

		self::assertStringContainsString( 'trip — Touring &lt;b&gt;', $html );
		self::assertStringContainsString( 'id="spr-routes-preset-trip-width" name="values[width]" value="8"', $html );
		self::assertStringContainsString( 'id="spr-routes-preset-new-width" name="values[width]" value=""', $html );
		self::assertStringContainsString( '<option value="">Use the site-wide setting</option>', $html );
		self::assertStringContainsString( '<option value="no" selected=\'selected\'>No</option>', $html, 'The preset turns statistics off.' );
		self::assertStringContainsString( 'Site-wide setting: No.', $html, 'The chart is off site-wide.' );
		self::assertStringContainsString( 'Delete preset trip', $html );
	}

	/**
	 * With no presets the page says so.
	 */
	#[Test]
	public function an_empty_preset_list_is_explained(): void {
		self::assertStringContainsString( 'There are no presets yet.', self::render() );
	}

	/**
	 * A save shows what was saved and the cache reminder (criterion 22).
	 */
	#[Test]
	public function a_save_shows_the_cache_reminder(): void {
		$this->transient = array(
			'operation' => 'display',
			'target'    => '',
			'message'   => 'Map display defaults saved.',
			'errors'    => array(),
			'rejected'  => array(),
			'confirm'   => null,
		);

		$html = self::render();

		self::assertStringContainsString( '<div class="notice notice-success" role="status"><p>Map display defaults saved.</p>', $html );
		self::assertStringContainsString( 'If your site uses a page-caching plugin, clear its cache so existing posts show the new settings.', $html );
	}

	/**
	 * Rejected fields show the submitted text, are marked invalid and are
	 * described by their message, which is also announced (criteria 4 and 24).
	 */
	#[Test]
	public function rejected_fields_are_marked_and_announced(): void {
		$this->transient = array(
			'operation' => 'display',
			'target'    => '',
			'message'   => 'Map display defaults saved.',
			'errors'    => array( 'width' => 'Not saved: enter a whole number from 1 to 20. The previous value is kept.' ),
			'rejected'  => array( 'width' => '"><script>alert(1)</script>' ),
			'confirm'   => null,
		);

		$html = self::render();

		self::assertStringContainsString( '<div class="notice notice-error" role="alert"><p>Some changes were not saved:</p><ul><li>Not saved: enter a whole number from 1 to 20.', $html );
		self::assertStringContainsString( 'value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"', $html );
		self::assertStringNotContainsString( '<script>alert(1)', $html );
		self::assertStringContainsString( 'aria-describedby="spr-routes-display-width-hint spr-routes-display-width-error" aria-invalid="true"', $html );
		self::assertStringContainsString( '<p class="spr-routes-settings__error" id="spr-routes-display-width-error">', $html );
	}

	/**
	 * Errors on a provider or preset form open that form.
	 */
	#[Test]
	public function a_form_with_errors_is_opened(): void {
		$this->stored    = Store::to_stored( self::site() );
		$this->transient = array(
			'operation' => 'save-provider',
			'target'    => 'thunderforest',
			'message'   => '',
			'errors'    => array( 'url' => 'Enter an https:// address.' ),
			'rejected'  => array( 'url' => 'http://x' ),
			'confirm'   => null,
		);

		$html = self::render();

		self::assertStringContainsString( '<details class="spr-routes-settings__item" open><summary>Edit OpenCycleMap</summary>', $html );
		self::assertStringContainsString( 'value="http://x"', $html );
		self::assertStringContainsString( '<details class="spr-routes-settings__item"><summary>Add a map provider</summary>', $html );

		$this->transient = array(
			'operation' => 'providers',
			'target'    => '',
			'message'   => '',
			'errors'    => array( 'default' => 'Not saved: the default map provider must be one of the enabled providers.' ),
			'rejected'  => array(),
			'confirm'   => null,
		);

		self::assertStringContainsString( 'aria-describedby="spr-routes-providers-error"', self::render() );

		$this->transient = array(
			'operation' => 'save-preset',
			'target'    => '',
			'message'   => '',
			'errors'    => array( 'name' => 'Use 1–40 lowercase letters.' ),
			'rejected'  => array( 'name' => 'Bad Name' ),
			'confirm'   => null,
		);

		self::assertStringContainsString( '<details class="spr-routes-settings__item" open><summary>Add a preset</summary>', self::render() );
	}

	/**
	 * A confirmation lists the posts and presets and resends the same change (criteria 13 and 16).
	 */
	#[Test]
	public function a_confirmation_lists_what_changes(): void {
		$this->transient = array(
			'operation' => 'providers',
			'target'    => '',
			'message'   => '',
			'errors'    => array(),
			'rejected'  => array(),
			'confirm'   => array(
				'message' => 'Disabling these providers changes the maps in the posts below.',
				'posts'   => array(
					array(
						'id'    => 11,
						'title' => 'Day <1>',
					),
					array(
						'id'    => 12,
						'title' => '',
					),
					'damaged',
				),
				'presets' => array( 'trip', 5 ),
				'fields'  => array(
					'operation' => 'providers',
					'default'   => 'osm',
					'enabled'   => array(
						'osm' => '1',
						'x'   => array(),
					),
					3           => 'numeric',
					'number'    => 5,
				),
			),
		);

		$html = self::render();

		self::assertStringContainsString( 'Please confirm this change.', $html );
		self::assertStringContainsString( '<a href="https://example.test/wp-admin/post.php?post=11&action=edit">Day &lt;1&gt;</a>', $html );
		self::assertStringContainsString( '(no title)', $html );
		self::assertStringContainsString( '<li>trip</li>', $html );
		self::assertStringContainsString( '<input type="hidden" name="default" value="osm">', $html );
		self::assertStringContainsString( '<input type="hidden" name="enabled[osm]" value="1">', $html );
		self::assertStringContainsString( '<input type="hidden" name="confirmed" value="1">', $html );
		self::assertStringContainsString( 'value="nonce-sprocketry_routes_settings_providers"', $html );
		self::assertSame( 2, substr_count( $html, 'name="operation" value="providers"' ), 'Once in the confirmation form and once in the provider table; never copied from the stored fields.' );
	}

	/**
	 * A confirmation with damaged parts still renders safely.
	 */
	#[Test]
	public function a_damaged_confirmation_renders_safely(): void {
		$this->transient = array(
			'operation' => 'delete-preset',
			'target'    => '',
			'message'   => '',
			'errors'    => array(),
			'rejected'  => array(),
			'confirm'   => array( 'message' => 5 ),
		);

		self::assertStringContainsString( 'Please confirm this change.', self::render() );
	}

	/**
	 * The import section previews what would change (criterion 18).
	 */
	#[Test]
	public function the_import_section_previews_the_change(): void {
		$this->old = array(
			'map_type'      => 'otm',
			'distance_unit' => 'yards',
		);

		$html = self::render();

		self::assertStringContainsString( 'id="spr-routes-import"', $html );
		self::assertStringContainsString( '<tr><th scope="row">Default map provider</th><td>otm</td><td>opentopomap</td></tr>', $html );
		self::assertStringContainsString( '<td>yards</td><td>Skipped: expected one of: km, mi.</td>', $html );
		self::assertStringContainsString( 'value="nonce-sprocketry_routes_settings_import"', $html );

		// The section is the last on the page, so the settings it changes are above it (1.0.0).
		self::assertStringContainsString( 'Importing them changes the settings above;', $html );
		self::assertFalse( strpos( $html, '<section', (int) strpos( $html, 'id="spr-routes-import"' ) ), 'No section follows the import section.' );

		// Not imported yet (1.0.0).
		self::assertStringNotContainsString( 'Imported on', $html );
		self::assertStringContainsString( '>Import</button>', $html );

		$this->old = array( 'unrelated' => 1 );
		self::assertStringContainsString( 'contain nothing that can be imported', self::render() );
	}

	/**
	 * After an import the section says when, warns that importing again
	 * overwrites later changes, and offers "Import again" (1.0.0).
	 */
	#[Test]
	public function an_import_shows_when_it_happened(): void {
		$this->old      = array( 'map_type' => 'otm' );
		$this->imported = '1796400000';

		$html = self::render();

		self::assertStringContainsString( '<strong>Imported on 4 December 2026.</strong> Importing again overwrites any changes made to these settings since then.', $html );
		self::assertStringContainsString( '>Import again</button>', $html );
		self::assertStringNotContainsString( '>Import</button>', $html );

		// A damaged record counts as never imported.
		$this->imported = 'yesterday';
		$html           = self::render();
		self::assertStringNotContainsString( 'Imported on', $html );
		self::assertStringContainsString( '>Import</button>', $html );
	}

	/**
	 * Administrators are told when stored settings were damaged (criterion 20).
	 */
	#[Test]
	public function damaged_settings_are_reported_to_administrators(): void {
		$this->stored = array(
			'version' => 1,
			'display' => array( 'width' => 99 ),
		);

		ob_start();
		self::page()->render_problems_notice();
		$html = (string) ob_get_clean();

		self::assertStringContainsString( 'some saved settings could not be used', $html );
		self::assertStringContainsString( 'The saved value for &quot;width&quot;', $html );
		self::assertStringContainsString( 'href="https://example.test/wp-admin/options-general.php?page=sprocketry-routes"', $html );

		Functions\when( 'current_user_can' )->justReturn( false );
		ob_start();
		self::page()->render_problems_notice();
		self::assertSame( '', ob_get_clean(), 'Editors do not see it.' );

		Functions\when( 'current_user_can' )->justReturn( true );
		$this->stored = false;
		ob_start();
		self::page()->render_problems_notice();
		self::assertSame( '', ob_get_clean(), 'Nothing to report.' );
	}
}
