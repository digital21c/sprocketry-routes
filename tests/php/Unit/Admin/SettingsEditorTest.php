<?php
/**
 * Tests for the settings page's form rules.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit\Admin;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\Attributes\UsesClass;
use Sprocketry\Routes\Admin\Confirmation;
use Sprocketry\Routes\Admin\EditOutcome;
use Sprocketry\Routes\Admin\SettingsEditor;
use Sprocketry\Routes\Admin\UsageScanner;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;
use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\GpxViewerImport;
use Sprocketry\Routes\Settings\ImportItem;
use Sprocketry\Routes\Settings\ImportPlan;
use Sprocketry\Routes\Settings\Preset;
use Sprocketry\Routes\Settings\Schema;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Tests\Unit\TestCase;
use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;

/**
 * Every form: valid saves, field-by-field rejection, consistency rules and
 * confirmation before removing something in use (settings release criteria
 * 4, 5, 8–16 and 19).
 */
#[CoversClass( SettingsEditor::class )]
#[CoversClass( EditOutcome::class )]
#[CoversClass( Confirmation::class )]
#[UsesClass( Labels::class )]
#[UsesClass( UsageScanner::class )]
#[UsesClass( ShortcodeParser::class )]
#[UsesClass( MapInspector::class )]
#[UsesClass( FieldRules::class )]
#[UsesClass( GpxViewerImport::class )]
#[UsesClass( ImportItem::class )]
#[UsesClass( ImportPlan::class )]
#[UsesClass( Preset::class )]
#[UsesClass( Schema::class )]
#[UsesClass( Setting::class )]
#[UsesClass( SiteSettings::class )]
#[UsesClass( Provider::class )]
#[UsesClass( Providers::class )]
final class SettingsEditorTest extends TestCase {

	/**
	 * A valid tile address using a key.
	 */
	private const KEYED_URL = 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}';

	/**
	 * Stubs the HTML filter used for attributions.
	 */
	protected function setUp(): void {
		parent::setUp();
		self::stub_kses();
		self::stub_shortcode_parser();
	}

	/**
	 * An editor whose posts use cyclosm, thunderforest and the "trip" preset.
	 *
	 * @return SettingsEditor
	 */
	private static function editor(): SettingsEditor {
		return new SettingsEditor(
			new UsageScanner(
				static fn (): array => array(
					array(
						'id'      => 11,
						'title'   => 'Day 1',
						'content' => '[gpx-view category="t" gpx-file="a.gpx" tiles="cyclosm" preset="trip"]',
					),
					array(
						'id'      => 12,
						'title'   => 'Day 2',
						'content' => '[gpx-view category="t" gpx-file="b.gpx" tiles="thunderforest"]',
					),
				)
			)
		);
	}

	/**
	 * Settings with an added keyed provider and two presets.
	 *
	 * @return SiteSettings
	 */
	private static function site(): SiteSettings {
		return SiteSettings::defaults()
			->with_providers(
				array_merge(
					Providers::builtins(),
					array( new Provider( 'thunderforest', 'OpenCycleMap', self::KEYED_URL, 'Thunderforest', 22, 'secretkey1234', true, false ) )
				)
			)
			->with_display( array( 'width' => 3 ) )
			->with_presets(
				array(
					'trip'  => new Preset(
						'trip',
						'Touring',
						array(
							'tiles' => 'cyclosm',
							'color' => '#0000ff',
						)
					),
					'quiet' => new Preset( 'quiet', '', array( 'chart' => false ) ),
				)
			);
	}

	/**
	 * A complete, valid display form.
	 *
	 * @return array<string, string>
	 */
	private static function display_form(): array {
		return array(
			'color'              => '#FF0000',
			'width'              => '6',
			'map-height'         => '500',
			'tiles'              => 'cyclosm',
			'distance-unit'      => 'mi',
			'elevation-unit'     => 'ft',
			'min-elevation-span' => '20',
			'chart'              => '1',
			'download'           => '1',
			'markers'            => 'pins',
			'scroll'             => 'direct',
			'distance-markers'   => '1',
			'arrows'             => '1',
			'unit-switch'        => '1',
		);
	}

	/**
	 * Returns the settings an outcome saves, failing if it saves nothing.
	 *
	 * @param EditOutcome $outcome Outcome.
	 * @return SiteSettings
	 */
	private static function saved( EditOutcome $outcome ): SiteSettings {
		self::assertNotNull( $outcome->settings, 'Expected the outcome to save settings.' );

		return $outcome->settings;
	}

	/**
	 * A valid display form saves every field; an unticked box means off.
	 */
	#[Test]
	public function the_display_form_saves_every_field(): void {
		$outcome = self::editor()->display( self::site(), self::display_form() );
		$saved   = self::saved( $outcome );

		self::assertSame( array(), $outcome->errors );
		self::assertSame( 'Map display defaults saved.', $outcome->message );
		self::assertSame(
			array(
				'width'              => 6,
				'color'              => '#ff0000',
				'map-height'         => 500,
				'tiles'              => 'cyclosm',
				'distance-unit'      => 'mi',
				'elevation-unit'     => 'ft',
				'min-elevation-span' => 20,
				'stats'              => false,
				'markers'            => 'pins',
				'scroll'             => 'direct',
			),
			$saved->display
		);
	}

	/**
	 * Each invalid field is rejected on its own; the previous value is kept and
	 * the message names the allowed values (criterion 4).
	 *
	 * @param string $field   Field.
	 * @param mixed  $value   Submitted value.
	 * @param string $allowed Expected description of allowed values.
	 */
	#[Test]
	#[DataProvider( 'invalid_display_fields' )]
	public function invalid_display_fields_are_rejected_one_by_one( string $field, mixed $value, string $allowed ): void {
		$form           = self::display_form();
		$form[ $field ] = $value;

		$outcome = self::editor()->display( self::site(), $form );
		$saved   = self::saved( $outcome );

		self::assertSame( array( $field ), array_keys( $outcome->errors ) );
		self::assertSame( 'Not saved: enter ' . $allowed . '. The previous value is kept.', self::at( $outcome->errors, $field ) );
		self::assertSame( self::site()->value( $field ), $saved->value( $field ), 'The previous value is kept.' );
		self::assertSame( 'mi', $saved->value( 'distance-unit' ), 'Valid fields in the same form are saved.' );
	}

	/**
	 * Invalid display values.
	 *
	 * @return array<string, array{string, mixed, string}>
	 */
	public static function invalid_display_fields(): array {
		return array(
			'width too large'     => array( 'width', '21', 'a whole number from 1 to 20' ),
			'width too small'     => array( 'width', '0', 'a whole number from 1 to 20' ),
			'width with unit'     => array( 'width', '5px', 'a whole number from 1 to 20' ),
			'height too small'    => array( 'map-height', '149', 'a whole number from 150 to 1200' ),
			'height too large'    => array( 'map-height', '1201', 'a whole number from 150 to 1200' ),
			'span empty'          => array( 'min-elevation-span', '', 'a whole number from 1 to 1000' ),
			'colour name'         => array( 'color', 'red', 'a colour such as #8b008b' ),
			'colour script'       => array( 'color', '<script>alert(1)</script>', 'a colour such as #8b008b' ),
			'colour missing'      => array( 'color', null, 'a colour such as #8b008b' ),
			'colour as array'     => array( 'color', array( '#fff' ), 'a colour such as #8b008b' ),
			'unknown provider'    => array( 'tiles', 'google', 'one of: osm, opentopomap, cyclosm, thunderforest' ),
			'unknown unit'        => array( 'elevation-unit', 'nm', 'one of: m, ft' ),
			'unknown marker'      => array( 'markers', 'flags', 'one of: dots, pins' ),
			'unknown scroll mode' => array( 'scroll', '../x', 'one of: modifier, direct' ),
			'tick box value'      => array( 'chart', 'on', 'yes or no' ),
		);
	}

	/**
	 * Restore built-in defaults clears the display section only (criterion 5).
	 */
	#[Test]
	public function restoring_defaults_resets_the_display_section_only(): void {
		$site    = self::site()->with_tolerances( 12.0, 3.0 );
		$outcome = self::editor()->restore_display( $site );
		$saved   = self::saved( $outcome );

		self::assertSame( array(), $saved->display );
		self::assertSame( 12.0, $saved->lateral );
		self::assertSame( $site->presets, $saved->presets );
		self::assertSame( $site->providers, $saved->providers );
	}

	/**
	 * Tolerances are saved field by field within 0.5–50 m (criterion 8).
	 */
	#[Test]
	public function tolerances_are_saved_field_by_field(): void {
		$valid = self::editor()->tolerances(
			self::site(),
			array(
				'lateral'   => '12.5',
				'elevation' => '0.5',
			)
		);

		self::assertSame( 12.5, self::saved( $valid )->lateral );
		self::assertSame( 0.5, self::saved( $valid )->elevation );
		self::assertSame( array(), $valid->errors );

		$mixed = self::editor()->tolerances(
			self::site(),
			array(
				'lateral'   => '50.5',
				'elevation' => '3',
			)
		);

		self::assertSame( 8.0, self::saved( $mixed )->lateral );
		self::assertSame( 3.0, self::saved( $mixed )->elevation );
		self::assertStringContainsString( 'from 0.5 to 50', self::at( $mixed->errors, 'lateral' ) );

		$missing = self::editor()->tolerances( self::site(), array( 'elevation' => array( '3' ) ) );
		self::assertSame( array( 'lateral', 'elevation' ), array_keys( $missing->errors ) );
	}

	/**
	 * The provider table needs one enabled provider, and the default must be enabled (criterion 12).
	 */
	#[Test]
	public function the_provider_table_keeps_a_usable_default(): void {
		$none = self::editor()->providers( self::site(), array( 'default' => 'osm' ), false );
		self::assertNull( $none->settings );
		self::assertSame( array( 'enabled' ), array_keys( $none->errors ) );

		$broken = self::editor()->providers(
			self::site(),
			array(
				'enabled' => 'x',
				'default' => 'osm',
			),
			false
		);
		self::assertSame( array( 'enabled' ), array_keys( $broken->errors ) );

		$disabled_default = self::editor()->providers(
			self::site(),
			array(
				'enabled' => array( 'osm' => '1' ),
				'default' => 'cyclosm',
			),
			false
		);
		self::assertNull( $disabled_default->settings );
		self::assertStringContainsString( 'default map provider must be one of the enabled', self::at( $disabled_default->errors, 'default' ) );
	}

	/**
	 * Disabling a provider that posts or presets use asks first, listing them;
	 * confirming applies it and clears it from presets (criterion 13).
	 */
	#[Test]
	public function disabling_a_used_provider_asks_first(): void {
		$form = array(
			'enabled' => array(
				'osm'           => '1',
				'opentopomap'   => '1',
				'thunderforest' => '1',
			),
			'default' => 'opentopomap',
		);

		$asked = self::editor()->providers( self::site(), $form, false );

		self::assertNull( $asked->settings );
		self::assertNotNull( $asked->confirm );
		self::assertSame(
			array(
				array(
					'id'    => 11,
					'title' => 'Day 1',
				),
			),
			$asked->confirm->posts
		);
		self::assertSame( array( 'trip' ), $asked->confirm->presets );

		$confirmed = self::editor()->providers( self::site(), $form, true );
		$saved     = self::saved( $confirmed );

		self::assertSame( array( 'osm', 'opentopomap', 'thunderforest' ), $saved->enabled_provider_keys() );
		self::assertSame( 'opentopomap', $saved->value( 'tiles' ) );
		self::assertSame( array( 'color' => '#0000ff' ), self::at( $saved->presets, 'trip' )->values );
		self::assertSame( 3, $saved->value( 'width' ), 'Other display defaults are kept.' );
		self::assertSame( 'Map providers saved.', $confirmed->message );
	}

	/**
	 * Disabling an unused provider needs no confirmation.
	 */
	#[Test]
	public function disabling_an_unused_provider_does_not_ask(): void {
		$outcome = self::editor()->providers(
			self::site(),
			array(
				'enabled' => array(
					'osm'           => '1',
					'cyclosm'       => '1',
					'thunderforest' => '1',
				),
				'default' => 'osm',
			),
			false
		);

		self::assertNull( $outcome->confirm );
		self::assertSame( array( 'osm', 'cyclosm', 'thunderforest' ), self::saved( $outcome )->enabled_provider_keys() );
	}

	/**
	 * A valid new provider is added, enabled, and usable as a default (criterion 9).
	 */
	#[Test]
	public function a_valid_provider_is_added(): void {
		$outcome = self::editor()->save_provider(
			self::site(),
			array(
				'key'         => 'cyclemap',
				'label'       => 'My cycle map',
				'url'         => 'https://tiles.example.com/{z}/{x}/{y}.png',
				'attribution' => '© <a href="https://example.com">Example</a>',
				'max-zoom'    => '18',
				'api-key'     => '',
			)
		);
		$added   = self::saved( $outcome )->provider( 'cyclemap' );

		self::assertSame( array(), $outcome->errors );
		self::assertSame( 'Map provider "My cycle map" saved.', $outcome->message );
		self::assertNotNull( $added );
		self::assertTrue( $added->enabled );
		self::assertFalse( $added->builtin );
		self::assertSame( 18, $added->max_zoom );
		self::assertContains( 'cyclemap', self::at( self::saved( $outcome )->schema(), 'tiles' )->choices, 'tiles="cyclemap" is now accepted.' );
	}

	/**
	 * Any invalid field means a new provider is not added (criterion 10).
	 *
	 * @param string $field Field.
	 * @param string $value Invalid value.
	 */
	#[Test]
	#[DataProvider( 'invalid_provider_fields' )]
	public function an_invalid_new_provider_is_not_added( string $field, string $value ): void {
		$form           = array(
			'key'         => 'cyclemap',
			'label'       => 'My cycle map',
			'url'         => self::KEYED_URL,
			'attribution' => 'Example',
			'max-zoom'    => '18',
			'api-key'     => 'abc',
		);
		$form[ $field ] = $value;

		$outcome = self::editor()->save_provider( self::site(), $form );

		self::assertNull( $outcome->settings );
		self::assertArrayHasKey( $field, $outcome->errors );
	}

	/**
	 * Invalid provider fields.
	 *
	 * @return array<string, array{string, string}>
	 */
	public static function invalid_provider_fields(): array {
		return array(
			'http address'        => array( 'url', 'http://t.example/{z}/{x}/{y}.png?apikey={apikey}' ),
			'missing {z}'         => array( 'url', 'https://t.example/{x}/{y}.png?apikey={apikey}' ),
			'empty attribution'   => array( 'attribution', '' ),
			'script attribution'  => array( 'attribution', '<script>alert(1)</script>Example' ),
			'zoom 0'              => array( 'max-zoom', '0' ),
			'zoom 23'             => array( 'max-zoom', '23' ),
			'key with space'      => array( 'api-key', 'a b' ),
			'empty label'         => array( 'label', '' ),
			'bad short name'      => array( 'key', 'My Map' ),
			'built-in short name' => array( 'key', 'osm' ),
			'taken short name'    => array( 'key', 'thunderforest' ),
		);
	}

	/**
	 * Editing keeps invalid fields' old values, keeps the key when the field
	 * is blank, and can remove it (criteria 10 and 11).
	 */
	#[Test]
	public function editing_a_provider_works_field_by_field(): void {
		$outcome = self::editor()->save_provider(
			self::site(),
			array(
				'original'    => 'thunderforest',
				'label'       => 'Cycle map',
				'url'         => 'http://bad.example/{z}/{x}/{y}.png',
				'attribution' => 'Maps © Thunderforest',
				'max-zoom'    => '99',
				'api-key'     => '',
			)
		);
		$edited  = self::saved( $outcome )->provider( 'thunderforest' );

		self::assertNotNull( $edited );
		self::assertSame( array( 'url', 'max-zoom' ), array_keys( $outcome->errors ) );
		self::assertSame( 'Cycle map', $edited->label );
		self::assertSame( self::KEYED_URL, $edited->url );
		self::assertSame( 22, $edited->max_zoom );
		self::assertSame( 'secretkey1234', $edited->api_key, 'A blank key field keeps the saved key.' );

		$new_key = self::saved(
			self::editor()->save_provider(
				self::site(),
				array(
					'original'    => 'thunderforest',
					'label'       => 'Cycle map',
					'url'         => self::KEYED_URL,
					'attribution' => 'Thunderforest',
					'max-zoom'    => '20',
					'api-key'     => 'newkey5678',
				)
			)
		)->provider( 'thunderforest' );

		self::assertSame( 'newkey5678', $new_key?->api_key );

		$removed = self::editor()->save_provider(
			self::site(),
			array(
				'original'       => 'thunderforest',
				'label'          => 'Cycle map',
				'url'            => 'https://tiles.example.com/{z}/{x}/{y}.png',
				'attribution'    => 'Thunderforest',
				'max-zoom'       => '20',
				'remove-api-key' => '1',
			)
		);

		self::assertSame( '', self::saved( $removed )->provider( 'thunderforest' )?->api_key );
	}

	/**
	 * The address and the key must agree.
	 */
	#[Test]
	public function the_address_and_key_must_agree(): void {
		$needs_key = self::editor()->save_provider(
			self::site(),
			array(
				'original'       => 'thunderforest',
				'label'          => 'Cycle map',
				'url'            => self::KEYED_URL,
				'attribution'    => 'Thunderforest',
				'max-zoom'       => '20',
				'remove-api-key' => '1',
			)
		);

		self::assertNull( $needs_key->settings );
		self::assertStringContainsString( 'an API key is required', self::at( $needs_key->errors, 'api-key' ) );

		$unused_key = self::editor()->save_provider(
			self::site(),
			array(
				'key'         => 'plain',
				'label'       => 'Plain',
				'url'         => 'https://tiles.example.com/{z}/{x}/{y}.png',
				'attribution' => 'Example',
				'max-zoom'    => '18',
				'api-key'     => 'abc',
			)
		);

		self::assertNull( $unused_key->settings );
		self::assertStringContainsString( 'no {apikey} placeholder', self::at( $unused_key->errors, 'api-key' ) );
	}

	/**
	 * Built-in and missing providers cannot be edited or deleted (decision Q5).
	 */
	#[Test]
	public function built_in_and_missing_providers_cannot_be_changed(): void {
		self::assertNull( self::editor()->save_provider( self::site(), array( 'original' => 'osm' ) )->settings );
		self::assertNull( self::editor()->save_provider( self::site(), array( 'original' => 'gone' ) )->settings );
		self::assertNull( self::editor()->delete_provider( self::site(), array( 'key' => 'osm' ), true )->settings );
		self::assertNull( self::editor()->delete_provider( self::site(), array( 'key' => 'gone' ), true )->settings );
	}

	/**
	 * The default provider and the last enabled provider cannot be deleted.
	 */
	#[Test]
	public function the_default_and_last_provider_cannot_be_deleted(): void {
		$default = self::editor()->delete_provider( self::site()->with_display( array( 'tiles' => 'thunderforest' ) ), array( 'key' => 'thunderforest' ), true );
		self::assertStringContainsString( 'this is the default map provider', self::at( $default->errors, 'key' ) );

		$only = self::site()->with_providers(
			array(
				self::at(
					Providers::builtins(
						array(
							'osm'         => false,
							'opentopomap' => false,
							'cyclosm'     => false,
						)
					),
					0
				),
				new Provider( 'a', 'A', 'https://a.example/{z}/{x}/{y}.png', 'A', 18, '', true, false ),
				new Provider( 'b', 'B', 'https://b.example/{z}/{x}/{y}.png', 'B', 18, '', false, false ),
			)
		)->with_display( array( 'tiles' => 'a' ) );
		$last = self::editor()->delete_provider( $only->with_providers( array_reverse( $only->providers ) ), array( 'key' => 'b' ), true );

		self::assertNotNull( $last->settings, 'Deleting a disabled provider is allowed while another is enabled.' );

		$sole = self::editor()->delete_provider(
			SiteSettings::defaults()->with_providers(
				array_merge(
					Providers::builtins(
						array(
							'osm'         => false,
							'opentopomap' => false,
							'cyclosm'     => false,
						)
					),
					array( new Provider( 'a', 'A', 'https://a.example/{z}/{x}/{y}.png', 'A', 18, '', true, false ) )
				)
			)->with_display( array( 'tiles' => 'osm' ) ),
			array( 'key' => 'a' ),
			true
		);
		self::assertStringContainsString( 'at least one map provider must stay enabled', self::at( $sole->errors, 'key' ) );
	}

	/**
	 * Deleting a used provider asks first; confirming deletes it (criterion 13).
	 */
	#[Test]
	public function deleting_a_used_provider_asks_first(): void {
		$site  = self::site()->with_presets( array( 'night' => new Preset( 'night', '', array( 'tiles' => 'thunderforest' ) ) ) );
		$asked = self::editor()->delete_provider( $site, array( 'key' => 'thunderforest' ), false );

		self::assertNull( $asked->settings );
		self::assertSame( array( 12 ), array_column( $asked->confirm->posts ?? array(), 'id' ) );
		self::assertSame( array( 'night' ), $asked->confirm?->presets );

		$deleted = self::editor()->delete_provider( $site, array( 'key' => 'thunderforest' ), true );
		$saved   = self::saved( $deleted );

		self::assertNull( $saved->provider( 'thunderforest' ) );
		self::assertSame( array(), self::at( $saved->presets, 'night' )->values );
		self::assertSame( 'Map provider "OpenCycleMap" deleted.', $deleted->message );
	}

	/**
	 * A new preset is added with only the options it sets (criteria 14 and 15).
	 */
	#[Test]
	public function a_preset_is_added_with_only_its_options(): void {
		$outcome = self::editor()->save_preset(
			self::site(),
			array(
				'name'        => 'night-rides',
				'description' => 'Dark map',
				'values'      => array(
					'color'   => '#FFFF00',
					'width'   => '',
					'chart'   => 'no',
					'markers' => 'pins',
				),
			)
		);
		$preset  = self::at( self::saved( $outcome )->presets, 'night-rides' );

		self::assertSame( array(), $outcome->errors );
		self::assertSame( 'Dark map', $preset->description );
		self::assertSame(
			array(
				'color'   => '#ffff00',
				'chart'   => false,
				'markers' => 'pins',
			),
			$preset->values
		);
		self::assertSame( array( 'night-rides', 'quiet', 'trip' ), array_keys( self::saved( $outcome )->presets ), 'Presets are kept in name order.' );
	}

	/**
	 * Preset names follow the rules and are unique (criterion 15).
	 *
	 * @param string $name Name.
	 */
	#[Test]
	#[DataProvider( 'invalid_preset_names' )]
	public function preset_names_are_checked( string $name ): void {
		$outcome = self::editor()->save_preset( self::site(), array( 'name' => $name ) );

		self::assertNull( $outcome->settings );
		self::assertArrayHasKey( 'name', $outcome->errors );
	}

	/**
	 * Names that are refused.
	 *
	 * @return array<string, array{string}>
	 */
	public static function invalid_preset_names(): array {
		return array(
			'empty'          => array( '' ),
			'capitals'       => array( 'Trip' ),
			'too long'       => array( str_repeat( 'a', 41 ) ),
			'path traversal' => array( '../trip' ),
			'taken'          => array( 'trip' ),
		);
	}

	/**
	 * Editing a preset works field by field; a missing preset is refused.
	 */
	#[Test]
	public function editing_a_preset_works_field_by_field(): void {
		$outcome = self::editor()->save_preset(
			self::site(),
			array(
				'original'    => 'trip',
				'description' => str_repeat( 'd', 201 ),
				'values'      => array(
					'color' => 'blue',
					'width' => '9',
					'tiles' => array( 'x' ),
				),
			)
		);
		$preset  = self::at( self::saved( $outcome )->presets, 'trip' );

		self::assertSame( array( 'description', 'values-color', 'values-tiles' ), array_keys( $outcome->errors ) );
		self::assertSame( 'Touring', $preset->description );
		self::assertSame(
			array(
				'color' => '#0000ff',
				'width' => 9,
				'tiles' => 'cyclosm',
			),
			$preset->values
		);

		$missing = self::editor()->save_preset( self::site(), array( 'original' => 'gone' ) );
		self::assertNull( $missing->settings );

		$new_with_bad_value = self::editor()->save_preset(
			self::site(),
			array(
				'name'   => 'new',
				'values' => 'x',
			)
		);
		self::assertSame( array(), self::at( self::saved( $new_with_bad_value )->presets, 'new' )->values );

		$new_with_bad_description = self::editor()->save_preset(
			self::site(),
			array(
				'name'        => 'other',
				'description' => "two\nlines",
				'values'      => array( 'width' => '0' ),
			)
		);
		self::assertSame( '', self::at( self::saved( $new_with_bad_description )->presets, 'other' )->description );
		self::assertSame( array(), self::at( self::saved( $new_with_bad_description )->presets, 'other' )->values );
	}

	/**
	 * Deleting a used preset asks first; an unused one goes straight away (criterion 16).
	 */
	#[Test]
	public function deleting_a_used_preset_asks_first(): void {
		$asked = self::editor()->delete_preset( self::site(), array( 'name' => 'trip' ), false );
		self::assertNull( $asked->settings );
		self::assertSame( array( 11 ), array_column( $asked->confirm->posts ?? array(), 'id' ) );

		$deleted = self::editor()->delete_preset( self::site(), array( 'name' => 'trip' ), true );
		self::assertSame( array( 'quiet' ), array_keys( self::saved( $deleted )->presets ) );
		self::assertSame( 'Preset "trip" deleted.', $deleted->message );

		$unused = self::editor()->delete_preset( self::site(), array( 'name' => 'quiet' ), false );
		self::assertSame( array( 'trip' ), array_keys( self::saved( $unused )->presets ) );

		self::assertNull( self::editor()->delete_preset( self::site(), array( 'name' => 'gone' ), true )->settings );
	}

	/**
	 * The import saves valid values and lists skipped ones (criteria 18 and 19).
	 */
	#[Test]
	public function the_import_lists_skipped_values(): void {
		$outcome = self::editor()->import(
			self::site(),
			array(
				'distance_unit' => 'mi',
				'height_unit'   => 'yards',
			)
		);

		self::assertSame( 'mi', self::saved( $outcome )->value( 'distance-unit' ) );
		self::assertSame( array( 'import-1' ), array_keys( $outcome->errors ) );
		self::assertStringStartsWith( 'Elevation unit ("yards"): Skipped', self::at( $outcome->errors, 'import-1' ) );

		$nothing = self::editor()->import( self::site(), false );
		self::assertNull( $nothing->settings );
		self::assertArrayHasKey( 'import', $nothing->errors );
	}
}
