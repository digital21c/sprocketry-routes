<?php
/**
 * Plans the one-off import of GPX Viewer's settings.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Works out what importing GPX Viewer's settings would change (settings
 * release design note, section 2E). Pure: it reads the old option's value and
 * the current settings, and returns the plan; the settings page shows the
 * plan and saves its result only after the administrator clicks Import.
 *
 * Every old value is checked exactly as if it had been typed on the settings
 * page. Invalid ones are skipped and listed. GPX Viewer's option is never
 * changed.
 */
final class GpxViewerImport {

	/**
	 * GPX Viewer's option (CLAUDE.md, "Old settings").
	 */
	public const OPTION = 'gpx_viewer_options';

	/**
	 * GPX Viewer's map types and the built-in providers they become.
	 */
	private const MAP_TYPES = array(
		'osm' => 'osm',
		'otm' => 'opentopomap',
	);

	/**
	 * Old key → new display setting, for values that carry over unchanged.
	 */
	private const DIRECT = array(
		'distance_unit' => 'distance-unit',
		'height_unit'   => 'elevation-unit',
		'step_min'      => 'min-elevation-span',
	);

	/**
	 * Plans the import.
	 *
	 * @param mixed        $old  Value of GPX Viewer's option (anything).
	 * @param SiteSettings $site Current settings.
	 * @return ImportPlan
	 */
	public static function plan( mixed $old, SiteSettings $site ): ImportPlan {
		$old     = is_array( $old ) ? $old : array();
		$schema  = $site->schema();
		$display = $site->display;
		$items   = array();

		if ( array_key_exists( 'map_type', $old ) ) {
			$type     = is_string( $old['map_type'] ) ? strtolower( trim( $old['map_type'] ) ) : '';
			$provider = self::MAP_TYPES[ $type ] ?? null;
			$value    = null === $provider ? null : ( $schema['tiles'] ?? null )?->normalise( $provider );

			$items[] = self::item( __( 'Default map provider', 'sprocketry-routes' ), $old['map_type'], $value, __( 'Open Street Map or Open Topo Map, with that provider enabled', 'sprocketry-routes' ) );

			if ( null !== $value ) {
				$display['tiles'] = $value;
			}
		}

		foreach ( self::DIRECT as $old_key => $new_key ) {
			if ( ! array_key_exists( $old_key, $old ) ) {
				continue;
			}

			$setting = $schema[ $new_key ] ?? null;
			$value   = $setting?->normalise( $old[ $old_key ] );

			$items[] = self::item( self::label( $new_key ), $old[ $old_key ], $value, (string) $setting?->allowed_values() );

			if ( null !== $value ) {
				$display[ $new_key ] = $value;
			}
		}

		$lateral   = $site->lateral;
		$elevation = $site->elevation;
		$range     = FieldRules::tolerance_allowed();

		if ( array_key_exists( 'min_xy_derivation', $old ) ) {
			$value   = FieldRules::tolerance( $old['min_xy_derivation'] );
			$items[] = self::item( __( 'Sideways tolerance (m)', 'sprocketry-routes' ), $old['min_xy_derivation'], $value, $range );
			$lateral = $value ?? $lateral;
		}

		if ( array_key_exists( 'min_el_derivation', $old ) ) {
			$value     = FieldRules::tolerance( $old['min_el_derivation'] );
			$items[]   = self::item( __( 'Elevation tolerance (m)', 'sprocketry-routes' ), $old['min_el_derivation'], $value, $range );
			$elevation = $value ?? $elevation;
		}

		return new ImportPlan( $items, $site->with_display( $display )->with_tolerances( $lateral, $elevation ) );
	}

	/**
	 * Builds one line of the plan.
	 *
	 * @param string                     $label   Setting name.
	 * @param mixed                      $old     GPX Viewer's value.
	 * @param string|int|bool|float|null $value   The checked new value, or null if invalid.
	 * @param string                     $allowed Description of acceptable values, for the skip reason.
	 * @return ImportItem
	 */
	private static function item( string $label, mixed $old, string|int|bool|float|null $value, string $allowed ): ImportItem {
		$shown = is_scalar( $old ) ? mb_substr( (string) $old, 0, 60 ) : '?';

		if ( null === $value ) {
			return new ImportItem(
				$label,
				$shown,
				null,
				sprintf(
					/* translators: %s: description of acceptable values. */
					__( 'Skipped: expected %s.', 'sprocketry-routes' ),
					$allowed
				)
			);
		}

		return new ImportItem( $label, $shown, is_float( $value ) ? self::metres( $value ) : (string) $value, null );
	}

	/**
	 * A tolerance as stored, with only the decimals it has (8, 8.5 or 8.25).
	 *
	 * @param float $value Metres.
	 * @return string Formatted for the site's language.
	 */
	private static function metres( float $value ): string {
		$hundredths = (int) round( $value * 100 );
		$decimals   = 0 !== $hundredths % 10 ? 2 : ( 0 !== $hundredths % 100 ? 1 : 0 );

		return number_format_i18n( $value, $decimals );
	}

	/**
	 * Human name of a directly imported setting.
	 *
	 * @param string $key Setting key.
	 * @return string
	 */
	private static function label( string $key ): string {
		return match ( $key ) {
			'distance-unit'  => __( 'Distance unit', 'sprocketry-routes' ),
			'elevation-unit' => __( 'Elevation unit', 'sprocketry-routes' ),
			default          => __( 'Smallest elevation range on the chart', 'sprocketry-routes' ),
		};
	}
}
