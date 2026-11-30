<?php
/**
 * Built-in map tile providers.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tiles;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The free, keyless tile providers approved as defaults (CLAUDE.md, "Map tiles").
 *
 * The settings page (a later feature) will make this list editable. Until
 * then it is fixed here. Attribution is HTML because Leaflet displays it as
 * HTML; it is a constant written by us, never user input.
 */
final class Providers {

	/**
	 * Provider shown first unless a setting chooses another.
	 */
	public const DEFAULT = 'osm';

	/**
	 * Provider definitions, in switcher order.
	 *
	 * @return array<string, array{label: string, url: string, attribution: string, maxZoom: int}>
	 */
	public static function all(): array {
		$osm_credit = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

		return array(
			'osm'         => array(
				'label'       => 'OpenStreetMap',
				'url'         => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
				'attribution' => $osm_credit,
				'maxZoom'     => 19,
			),
			'opentopomap' => array(
				'label'       => 'OpenTopoMap',
				'url'         => 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
				'attribution' => $osm_credit . ', SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
				'maxZoom'     => 17,
			),
			'cyclosm'     => array(
				'label'       => 'CyclOSM',
				'url'         => 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
				'attribution' => $osm_credit . ' | <a href="https://www.cyclosm.org">CyclOSM</a> hosted by <a href="https://openstreetmap.fr">OpenStreetMap France</a>',
				'maxZoom'     => 20,
			),
		);
	}

	/**
	 * Provider keys, in switcher order.
	 *
	 * @return list<string>
	 */
	public static function keys(): array {
		return array_keys( self::all() );
	}
}
