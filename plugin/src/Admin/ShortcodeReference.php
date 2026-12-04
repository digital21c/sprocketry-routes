<?php
/**
 * The shortcode reference on the GPX Files page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Settings\Labels;
use Sprocketry\Routes\Settings\Setting;
use Sprocketry\Routes\Settings\SiteSettings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Documents every form and attribute of `[gpx-view]` for editors, with this
 * site's current values (shortcode reference design note). The display
 * options come from the settings definition, so a new option is documented
 * as soon as it exists.
 */
final class ShortcodeReference {

	/**
	 * An example shortcode with a few overrides.
	 */
	private const EXAMPLE = '[gpx-view category="Taiwan 2026" gpx-file="day-1.gpx" map-height="500" distance-unit="mi" chart="no"]';

	/**
	 * Prints the reference, closed until the reader opens it.
	 *
	 * @param SiteSettings $site       The site-wide settings.
	 * @param bool         $can_manage Whether the user may change the site-wide settings.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	public function render( SiteSettings $site, bool $can_manage ): void {
		echo '<section class="spr-routes-admin__section spr-routes-admin__reference" aria-labelledby="spr-routes-reference-heading"><details>';
		printf(
			'<summary><h2 id="spr-routes-reference-heading">%s</h2></summary>',
			esc_html__( 'Shortcode reference', 'sprocketry-routes' )
		);
		printf(
			'<p>%s</p>',
			esc_html__( 'Add a map to a post or page with the [gpx-view] shortcode. The Copy shortcode and Copy overview shortcode buttons in the library above give you the right one for each file and category; add any options below to it.', 'sprocketry-routes' )
		);

		$this->forms();
		$this->file_attributes( $site );
		$this->display_options( $site );
		$this->rules( $can_manage );

		echo '</details></section>';
	}

	/**
	 * The three forms of the shortcode.
	 */
	private function forms(): void {
		printf( '<h3>%s</h3>', esc_html__( 'Three forms', 'sprocketry-routes' ) );
		$category = __( 'Category', 'sprocketry-routes' );
		$this->table(
			__( 'The three forms of the shortcode', 'sprocketry-routes' ),
			array( __( 'Shortcode', 'sprocketry-routes' ), __( 'Shows', 'sprocketry-routes' ) ),
			array(
				array(
					sprintf(
						'[gpx-view category="%1$s" gpx-file="%2$s"]',
						$category,
						/* translators: Example file name in the shortcode reference; keep the ".gpx" ending. */
						__( 'file.gpx', 'sprocketry-routes' )
					),
					__( 'A single map: one GPX file on a map, with its elevation chart, statistics and download link.', 'sprocketry-routes' ),
				),
				array(
					sprintf( '[gpx-view category="%s"]', $category ),
					__( 'A trip overview: every GPX file in the category on one map, one colour per ride, with a list of the rides and the trip\'s totals. Each ride links to the oldest published post that shows it as a single map. Picking a ride shows its chart and statistics.', 'sprocketry-routes' ),
				),
				array(
					'[gpx-view]',
					__( 'Nothing for readers. In GPX Viewer it opened a track editor, which this plugin doesn\'t have; editors see a note.', 'sprocketry-routes' ),
				),
			)
		);
	}

	/**
	 * The attributes that pick the file and the preset.
	 *
	 * @param SiteSettings $site The site-wide settings, for the presets.
	 */
	private function file_attributes( SiteSettings $site ): void {
		$presets = array();

		foreach ( $site->presets as $preset ) {
			$presets[] = '' === $preset->description ? $preset->name : sprintf(
				/* translators: 1: preset name, 2: its description. */
				__( '%1$s (%2$s)', 'sprocketry-routes' ),
				$preset->name,
				$preset->description
			);
		}

		// Whole sentences, so translators control the spacing between them (SR-54).
		$preset_text = array() === $presets
			? __( 'Applies a named set of display options from the settings page; the shortcode\'s own options still win. This site has no presets yet.', 'sprocketry-routes' )
			: sprintf(
				/* translators: %s: comma-separated list of preset names, each with its description. */
				__( 'Applies a named set of display options from the settings page; the shortcode\'s own options still win. Presets on this site: %s.', 'sprocketry-routes' ),
				implode( ', ', $presets )
			);

		printf( '<h3>%s</h3>', esc_html__( 'Which file', 'sprocketry-routes' ) );
		$this->table(
			__( 'Attributes that choose the file and the preset', 'sprocketry-routes' ),
			array( __( 'Attribute', 'sprocketry-routes' ), __( 'Use', 'sprocketry-routes' ) ),
			array(
				array( 'category', __( 'Required. The category the GPX file was uploaded to, by name or slug.', 'sprocketry-routes' ) ),
				array( 'gpx-file', __( 'The file name, including .gpx. Leave it out for a trip overview.', 'sprocketry-routes' ) ),
				array( 'preset', $preset_text ),
			)
		);
	}

	/**
	 * Every display option, from the settings definition.
	 *
	 * @param SiteSettings $site The site-wide settings.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	private function display_options( SiteSettings $site ): void {
		$rows = array();

		foreach ( $site->schema() as $key => $setting ) {
			$rows[] = array(
				$key,
				Labels::purpose( $key ),
				self::allowed( $site, $setting ),
				Labels::as_text( $setting->default_value ),
				Labels::as_text( $site->value( $key ) ),
			);
		}

		printf( '<h3>%s</h3>', esc_html__( 'Display options', 'sprocketry-routes' ) );
		printf(
			'<p>%s</p>',
			esc_html__( 'Each option changes this map only. Leave an option out to use the site-wide setting, so a change on the settings page reaches every map. Options apply in this order, later ones winning: built-in default, site-wide setting, preset, shortcode.', 'sprocketry-routes' )
		);
		$this->table(
			__( 'Display options', 'sprocketry-routes' ),
			array(
				__( 'Attribute', 'sprocketry-routes' ),
				__( 'What it does', 'sprocketry-routes' ),
				__( 'Allowed values', 'sprocketry-routes' ),
				__( 'Built-in default', 'sprocketry-routes' ),
				__( 'This site now', 'sprocketry-routes' ),
			),
			$rows,
			array( 0, 3, 4 )
		);
		printf(
			'<p>%1$s <code>%2$s</code></p>',
			esc_html__( 'Example:', 'sprocketry-routes' ),
			esc_html( self::EXAMPLE )
		);
	}

	/**
	 * How values are written, and what happens to mistakes.
	 *
	 * @param bool $can_manage Whether the user may change the site-wide settings.
	 */
	private function rules( bool $can_manage ): void {
		printf( '<h3>%s</h3>', esc_html__( 'Mistakes', 'sprocketry-routes' ) );
		printf(
			'<p>%s</p>',
			esc_html__( 'Write each value in quotes, such as width="8". Every value is checked each time the page is shown. A value that isn\'t allowed, or an attribute name that isn\'t recognised, is ignored and the setting below it is used, so readers never see an error. Editors see a notice on the post explaining what is wrong.', 'sprocketry-routes' )
		);
		printf(
			'<p><a href="%1$s">%2$s</a>',
			esc_url( admin_url( 'admin.php?page=' . ShortcodeCheckPage::SLUG ) ),
			esc_html__( 'Shortcode check lists every problem on the site.', 'sprocketry-routes' )
		);

		if ( $can_manage ) {
			printf(
				' <a href="%1$s">%2$s</a>',
				esc_url( admin_url( 'options-general.php?page=' . SettingsPage::SLUG ) ),
				esc_html__( 'Change the site-wide settings and presets.', 'sprocketry-routes' )
			);
		}

		echo '</p>';
	}

	/**
	 * A setting's allowed values: each choice with its name, or the rule.
	 *
	 * @param SiteSettings $site    The site-wide settings, for provider names.
	 * @param Setting      $setting The setting.
	 * @return string
	 */
	private static function allowed( SiteSettings $site, Setting $setting ): string {
		if ( Setting::TYPE_CHOICE !== $setting->type ) {
			return $setting->allowed_values();
		}

		return implode(
			', ',
			array_map(
				static fn ( string $choice ): string => sprintf(
					/* translators: 1: a value as written in the shortcode, 2: its name. */
					__( '%1$s (%2$s)', 'sprocketry-routes' ),
					$choice,
					Labels::value_label( $site, $setting, $choice )
				),
				$setting->choices
			)
		);
	}

	/**
	 * Prints a table of plain-text cells.
	 *
	 * @param string             $caption Caption, for screen readers.
	 * @param list<string>       $headers Column headings.
	 * @param list<list<string>> $rows    Cells, as plain text.
	 * @param list<int>          $code    Columns shown as code; the first is always a row heading.
	 */
	private function table( string $caption, array $headers, array $rows, array $code = array( 0 ) ): void {
		printf( '<table class="widefat striped spr-routes-admin__reference-table"><caption class="screen-reader-text">%s</caption><thead><tr>', esc_html( $caption ) );

		foreach ( $headers as $header ) {
			printf( '<th scope="col">%s</th>', esc_html( $header ) );
		}

		echo '</tr></thead><tbody>';

		foreach ( $rows as $cells ) {
			echo '<tr>';

			foreach ( $cells as $column => $text ) {
				$cell = in_array( $column, $code, true ) ? '<code>' . esc_html( $text ) . '</code>' : esc_html( $text );

				printf( 0 === $column ? '<th scope="row">%s</th>' : '<td>%s</td>', $cell ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the cell's text was escaped on the line above.
			}

			echo '</tr>';
		}

		echo '</tbody></table>';
	}
}
