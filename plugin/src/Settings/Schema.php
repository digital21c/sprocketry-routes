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
 * approved in docs/features/single-map-viewer.md (section 3).
 */
final class Schema {

	/**
	 * All display settings, keyed by setting key.
	 *
	 * @return array<string, Setting>
	 */
	public static function settings(): array {
		$settings = array(
			// Default colour and width keep existing posts looking the same (decision Q1).
			Setting::colour( 'color', '#00ff00' ),
			Setting::integer( 'width', 5, 1, 20 ),
			Setting::integer( 'map-height', 400, 150, 1200 ),
			Setting::choice( 'tiles', Providers::DEFAULT, Providers::keys() ),
			Setting::choice( 'distance-unit', 'km', array( 'km', 'mi' ) ),
			Setting::choice( 'elevation-unit', 'm', array( 'm', 'ft' ) ),
			Setting::integer( 'min-elevation-span', 10, 1, 1000 ),
			Setting::switch( 'chart', true ),
			Setting::switch( 'stats', true ),
			Setting::switch( 'download', true ),
		);

		$by_key = array();
		foreach ( $settings as $setting ) {
			$by_key[ $setting->key ] = $setting;
		}

		return $by_key;
	}
}
