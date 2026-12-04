<?php
/**
 * The list of display settings.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

use Sprocketry\Routes\Tiles\Providers;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Every display setting, with built-in defaults and allowed values, as
 * approved in the design notes: single-map viewer (section 3), the settings
 * release and viewer polish (docs/features/).
 */
final class Schema {

	/**
	 * Values of the marker style setting (settings release, decision Q3).
	 */
	public const MARKER_STYLES = array( 'dots', 'pins' );

	/**
	 * Values of the scrolling setting (settings release, decision Q4).
	 */
	public const SCROLL_MODES = array( 'modifier', 'direct' );

	/**
	 * All display settings, keyed by setting key.
	 *
	 * @param list<string> $provider_keys Keys of the enabled tile providers, which the `tiles` setting may name.
	 * @return array<string, Setting>
	 */
	public static function settings( array $provider_keys = array() ): array {
		$provider_keys = array() === $provider_keys ? Providers::keys() : $provider_keys;
		$default_tiles = in_array( Providers::DEFAULT, $provider_keys, true ) ? Providers::DEFAULT : (string) reset( $provider_keys );

		$settings = array(
			// Dark magenta stands out on OpenStreetMap and passes WCAG 1.4.11 (product manager, 2026-12-04).
			Setting::colour( 'color', '#8b008b' ),
			Setting::integer( 'width', 5, 1, 20 ),
			Setting::integer( 'map-height', 400, 150, 1200 ),
			Setting::choice( 'tiles', $default_tiles, $provider_keys ),
			Setting::choice( 'distance-unit', 'km', array( 'km', 'mi' ) ),
			Setting::choice( 'elevation-unit', 'm', array( 'm', 'ft' ) ),
			Setting::integer( 'min-elevation-span', 10, 1, 1000 ),
			Setting::switch( 'chart', true ),
			Setting::switch( 'stats', true ),
			Setting::switch( 'download', true ),
			Setting::choice( 'markers', 'dots', self::MARKER_STYLES ),
			Setting::choice( 'scroll', 'modifier', self::SCROLL_MODES ),
			// Viewer polish (0.7.0), defaults approved as decisions Q3–Q5.
			// Gradient display starts off; readers switch it on with the toggle (2026-12-03).
			Setting::switch( 'gradient', false ),
			Setting::switch( 'gradient-track', false ),
			Setting::switch( 'distance-markers', true ),
			Setting::switch( 'arrows', true ),
			Setting::switch( 'unit-switch', true ),
		);

		$by_key = array();
		foreach ( $settings as $setting ) {
			$by_key[ $setting->key ] = $setting;
		}

		return $by_key;
	}
}
