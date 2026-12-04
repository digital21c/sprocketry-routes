<?php
/**
 * Human wording for the display settings: their names, their values and
 * what each one does.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * One place for the words the settings page and the shortcode reference use
 * for each display setting, so both always describe a setting the same way.
 */
final class Labels {

	/**
	 * Human name of a display setting.
	 *
	 * @param string $key Setting key.
	 * @return string
	 */
	public static function label( string $key ): string {
		return match ( $key ) {
			'color'              => __( 'Track colour', 'sprocketry-routes' ),
			'width'              => __( 'Track width (px)', 'sprocketry-routes' ),
			'map-height'         => __( 'Map height (px)', 'sprocketry-routes' ),
			'tiles'              => __( 'Default map provider', 'sprocketry-routes' ),
			'distance-unit'      => __( 'Distance unit', 'sprocketry-routes' ),
			'elevation-unit'     => __( 'Elevation unit', 'sprocketry-routes' ),
			'min-elevation-span' => __( 'Smallest elevation range on the chart', 'sprocketry-routes' ),
			'chart'              => __( 'Show the elevation chart', 'sprocketry-routes' ),
			'stats'              => __( 'Show the statistics', 'sprocketry-routes' ),
			'download'           => __( 'Show the download button', 'sprocketry-routes' ),
			'markers'            => __( 'Marker style', 'sprocketry-routes' ),
			'scroll'             => __( 'Scrolling over maps', 'sprocketry-routes' ),
			'gradient'           => __( 'Start with gradient colours shown on charts', 'sprocketry-routes' ),
			'gradient-track'     => __( 'Colour the track on the map by gradient', 'sprocketry-routes' ),
			'distance-markers'   => __( 'Show distance markers on the track', 'sprocketry-routes' ),
			'arrows'             => __( 'Show direction arrows on the track', 'sprocketry-routes' ),
			'unit-switch'        => __( 'Show the km / mi button on maps', 'sprocketry-routes' ),
			default              => $key,
		};
	}

	/**
	 * What a display setting does, for the shortcode reference
	 * (shortcode reference design note, section 2).
	 *
	 * @param string $key Setting key.
	 * @return string An empty string for a setting with no description.
	 */
	public static function purpose( string $key ): string {
		return match ( $key ) {
			'color'              => __( 'Colour of the track on a single map. No effect on a trip overview, where each ride has its own colour.', 'sprocketry-routes' ),
			'width'              => __( 'Width of the track line, in pixels.', 'sprocketry-routes' ),
			'map-height'         => __( 'Height of the map, in pixels.', 'sprocketry-routes' ),
			'tiles'              => __( 'The map provider the map starts with. Readers can switch with the layer button.', 'sprocketry-routes' ),
			'distance-unit'      => __( 'The unit distances start in. The km / mi button switches distances and elevations together.', 'sprocketry-routes' ),
			'elevation-unit'     => __( 'The unit elevations start in.', 'sprocketry-routes' ),
			'min-elevation-span' => __( 'The smallest range the elevation axis covers, in the elevation unit, so a flat ride doesn\'t look hilly.', 'sprocketry-routes' ),
			'chart'              => __( 'Show the elevation chart.', 'sprocketry-routes' ),
			'stats'              => __( 'Show the statistics: distance, elevations, climbing and duration.', 'sprocketry-routes' ),
			'download'           => __( 'Show the Download GPX link.', 'sprocketry-routes' ),
			'markers'            => __( 'Style of the start, finish and waypoint markers.', 'sprocketry-routes' ),
			'scroll'             => __( 'How the scroll wheel and fingers act on the map. With "modifier", the page scrolls past the map: Ctrl or ⌘ + scroll zooms, and two fingers move the map. With "direct", the wheel zooms and one finger moves the map.', 'sprocketry-routes' ),
			'gradient'           => __( 'Start with gradient colours shown on the chart. Readers switch them with the Gradient toggle.', 'sprocketry-routes' ),
			'gradient-track'     => __( 'Also colour the track on the map by gradient while gradient colours are shown.', 'sprocketry-routes' ),
			'distance-markers'   => __( 'Distance markers along the track. On a trip overview, on the picked ride only.', 'sprocketry-routes' ),
			'arrows'             => __( 'Direction arrows along the track. On a trip overview, on the picked ride only.', 'sprocketry-routes' ),
			'unit-switch'        => __( 'Show the km / mi button on the map.', 'sprocketry-routes' ),
			default              => '',
		};
	}

	/**
	 * Human name of a setting's value.
	 *
	 * @param SiteSettings    $site    Current settings (for provider names).
	 * @param Setting         $setting The setting.
	 * @param string|int|bool $value   Value.
	 * @return string
	 */
	public static function value_label( SiteSettings $site, Setting $setting, string|int|bool $value ): string {
		if ( is_bool( $value ) ) {
			return $value ? __( 'Yes', 'sprocketry-routes' ) : __( 'No', 'sprocketry-routes' );
		}

		$text = (string) $value;

		return match ( $setting->key . ':' . $text ) {
			'distance-unit:km' => __( 'Kilometres', 'sprocketry-routes' ),
			'distance-unit:mi' => __( 'Miles', 'sprocketry-routes' ),
			'elevation-unit:m' => __( 'Metres', 'sprocketry-routes' ),
			'elevation-unit:ft' => __( 'Feet', 'sprocketry-routes' ),
			'markers:dots'     => __( 'Dots', 'sprocketry-routes' ),
			'markers:pins'     => __( 'Pins', 'sprocketry-routes' ),
			'scroll:modifier'  => __( 'Ctrl + scroll to zoom, two fingers to move (recommended)', 'sprocketry-routes' ),
			'scroll:direct'    => __( 'Scroll wheel zooms, one finger moves', 'sprocketry-routes' ),
			default            => 'tiles' === $setting->key ? ( $site->provider( $text )->label ?? $text ) : $text,
		};
	}

	/**
	 * A setting value as written in a shortcode or a form: switches as "yes" or "no".
	 *
	 * @param string|int|bool $value Value.
	 * @return string
	 */
	public static function as_text( string|int|bool $value ): string {
		return is_bool( $value ) ? ( $value ? 'yes' : 'no' ) : (string) $value;
	}

	/**
	 * The label of a point-reduction tolerance, as the settings page and the
	 * GPX Viewer import show it (security review SR-51).
	 *
	 * @param 'lateral'|'elevation' $which Which tolerance.
	 * @return string Translated label.
	 */
	public static function tolerance( string $which ): string {
		return 'lateral' === $which
			? __( 'Sideways tolerance (m)', 'sprocketry-routes' )
			: __( 'Elevation tolerance (m)', 'sprocketry-routes' );
	}
}
