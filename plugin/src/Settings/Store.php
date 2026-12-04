<?php
/**
 * Reads and writes the site-wide settings.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

use Sprocketry\Routes\Tiles\Provider;
use Sprocketry\Routes\Tiles\Providers;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The single WordPress option holding the settings, with a schema version
 * (CLAUDE.md, "Re-validate stored data on read").
 *
 * Stored data is checked on every read exactly as if it had just been typed.
 * Anything damaged or out of range falls back to the built-in default and is
 * listed in SiteSettings::$problems for an administrator notice; it never
 * breaks a map.
 *
 * Stored format, version 1:
 *
 *     version     1
 *     display     { setting key: value }       only values set site-wide
 *     tolerances  { lateral: float, elevation: float }
 *     providers   { builtin: { key: enabled }, custom: { key: { label, url, attribution, maxZoom, apiKey, enabled } } }
 *     presets     { name: { description, values: { setting key: value } } }
 *
 * Version 0 is 0.3.x and earlier, which had no settings page: any flat
 * setting keys found are read as display defaults.
 */
final class Store {

	/**
	 * Name of the WordPress option.
	 */
	public const OPTION = 'sprocketry_routes_settings';

	/**
	 * Current schema version.
	 */
	public const VERSION = 1;

	/**
	 * Loads the site's settings.
	 *
	 * @return SiteSettings
	 */
	public function load(): SiteSettings {
		return self::from_stored( get_option( self::OPTION, false ) );
	}

	/**
	 * Whether the stored settings come from a newer version of the plugin.
	 *
	 * @return bool
	 */
	public function newer_version_stored(): bool {
		$raw = get_option( self::OPTION, false );

		return is_array( $raw ) && is_int( $raw['version'] ?? null ) && $raw['version'] > self::VERSION;
	}

	/**
	 * Saves the site's settings.
	 *
	 * Settings saved by a newer version of the plugin are never overwritten
	 * (security review SR-22): after going back to an older version, a save
	 * would otherwise replace them all with this version's reading of them.
	 *
	 * @param SiteSettings $settings Settings (already validated).
	 * @return bool Whether the option now holds these settings.
	 */
	public function save( SiteSettings $settings ): bool {
		if ( $this->newer_version_stored() ) {
			return false;
		}

		$stored = self::to_stored( $settings );

		return update_option( self::OPTION, $stored ) || get_option( self::OPTION ) === $stored;
	}

	/**
	 * Converts settings to the stored format.
	 *
	 * @param SiteSettings $settings Settings.
	 * @return array<string, mixed>
	 */
	public static function to_stored( SiteSettings $settings ): array {
		$builtin = array();
		$custom  = array();

		foreach ( $settings->providers as $provider ) {
			if ( $provider->builtin ) {
				$builtin[ $provider->key ] = $provider->enabled;
				continue;
			}

			$custom[ $provider->key ] = array(
				'label'       => $provider->label,
				'url'         => $provider->url,
				'attribution' => $provider->attribution,
				'maxZoom'     => $provider->max_zoom,
				'apiKey'      => $provider->api_key,
				'enabled'     => $provider->enabled,
			);
		}

		$presets = array();

		foreach ( $settings->presets as $name => $preset ) {
			$presets[ $name ] = array(
				'description' => $preset->description,
				'values'      => $preset->values,
			);
		}

		return array(
			'version'    => self::VERSION,
			'display'    => $settings->display,
			'tolerances' => array(
				'lateral'   => $settings->lateral,
				'elevation' => $settings->elevation,
			),
			'providers'  => array(
				'builtin' => $builtin,
				'custom'  => $custom,
			),
			'presets'    => $presets,
		);
	}

	/**
	 * Reads and re-validates stored settings.
	 *
	 * @param mixed $raw Value of the option (anything).
	 * @return SiteSettings
	 */
	public static function from_stored( mixed $raw ): SiteSettings {
		if ( false === $raw || null === $raw || '' === $raw ) {
			return SiteSettings::defaults();
		}

		if ( ! is_array( $raw ) ) {
			return self::with_problems( SiteSettings::defaults(), array( __( 'The saved Sprocketry Routes settings are damaged, so the built-in defaults are being used.', 'sprocketry-routes' ) ) );
		}

		$version = $raw['version'] ?? 0;

		if ( 0 === $version ) {
			// 0.3.x and earlier: flat display keys, nothing else.
			$raw = array( 'display' => $raw );
		} elseif ( self::VERSION !== $version ) {
			return self::with_problems( SiteSettings::defaults(), array( __( 'The saved Sprocketry Routes settings come from an unknown version, so the built-in defaults are being used.', 'sprocketry-routes' ) ) );
		}

		$problems  = array();
		$providers = self::providers( $raw['providers'] ?? array(), $problems );
		$settings  = SiteSettings::defaults()->with_providers( $providers );
		$schema    = $settings->schema();
		$display   = self::values( $raw['display'] ?? array(), $schema, null, $problems );
		$presets   = self::presets( $raw['presets'] ?? array(), $schema, $problems );

		[ $lateral, $elevation ] = self::tolerances( $raw['tolerances'] ?? array(), $problems );

		return new SiteSettings( $display, $lateral, $elevation, $providers, $presets, $problems );
	}

	/**
	 * A copy of settings carrying problems.
	 *
	 * @param SiteSettings $settings Settings.
	 * @param list<string> $problems Problems.
	 * @return SiteSettings
	 */
	private static function with_problems( SiteSettings $settings, array $problems ): SiteSettings {
		return new SiteSettings( $settings->display, $settings->lateral, $settings->elevation, $settings->providers, $settings->presets, $problems );
	}

	/**
	 * Reads the providers: built-in enabled flags and added providers.
	 *
	 * @param mixed        $raw      Stored providers.
	 * @param list<string> $problems Problems found, appended to.
	 * @return list<Provider>
	 */
	private static function providers( mixed $raw, array &$problems ): array {
		$raw     = is_array( $raw ) ? $raw : array();
		$enabled = array();

		foreach ( Providers::keys() as $key ) {
			$flag = is_array( $raw['builtin'] ?? null ) ? ( $raw['builtin'][ $key ] ?? true ) : true;

			if ( ! is_bool( $flag ) ) {
				// Never fixed silently (code review CR-19).
				$problems[] = sprintf(
					/* translators: %s: provider short name, e.g. "cyclosm". */
					__( 'The saved setting for map provider "%s" is damaged, so it is enabled.', 'sprocketry-routes' ),
					$key
				);
			}

			$enabled[ $key ] = is_bool( $flag ) ? $flag : true;
		}

		$providers = Providers::builtins( $enabled );
		$custom    = is_array( $raw['custom'] ?? null ) ? $raw['custom'] : array();

		foreach ( $custom as $key => $entry ) {
			$provider = self::custom_provider( $key, $entry );

			if ( null === $provider ) {
				$problems[] = sprintf(
					/* translators: %s: provider name. */
					__( 'The saved map provider "%s" is damaged and has been ignored.', 'sprocketry-routes' ),
					is_string( $key ) ? mb_substr( $key, 0, 40 ) : '?'
				);
				continue;
			}

			$providers[] = $provider;
		}

		if ( array() === array_filter( $providers, static fn ( Provider $provider ): bool => $provider->enabled ) ) {
			$problems[] = __( 'No map provider was enabled, so OpenStreetMap has been enabled.', 'sprocketry-routes' );

			foreach ( $providers as $index => $provider ) {
				if ( Providers::DEFAULT === $provider->key ) {
					$providers[ $index ] = $provider->with_enabled( true );
				}
			}
		}

		return $providers;
	}

	/**
	 * Reads and checks one added provider.
	 *
	 * @param int|string $key   Stored key.
	 * @param mixed      $entry Stored fields.
	 * @return Provider|null The provider, or null if anything is invalid.
	 */
	private static function custom_provider( int|string $key, mixed $entry ): ?Provider {
		if ( ! is_string( $key ) || null !== FieldRules::identifier_problem( $key ) || FieldRules::is_builtin_provider( $key ) || ! is_array( $entry ) ) {
			return null;
		}

		$label       = $entry['label'] ?? null;
		$url         = $entry['url'] ?? null;
		$attribution = $entry['attribution'] ?? null;
		$api_key     = $entry['apiKey'] ?? '';
		$enabled     = $entry['enabled'] ?? null;
		$max_zoom    = FieldRules::integer( $entry['maxZoom'] ?? null, FieldRules::ZOOM_MIN, FieldRules::ZOOM_MAX );

		if ( ! is_string( $label ) || ! is_string( $url ) || ! is_string( $attribution ) || ! is_string( $api_key ) || ! is_bool( $enabled ) || null === $max_zoom ) {
			return null;
		}

		$valid = null === FieldRules::text_problem( $label, FieldRules::LABEL_MAX, true )
			&& null === FieldRules::tile_url_problem( $url )
			&& null === FieldRules::attribution_problem( $attribution )
			&& null === FieldRules::api_key_problem( $api_key );

		return $valid ? new Provider( $key, $label, $url, $attribution, $max_zoom, $api_key, $enabled, false ) : null;
	}

	/**
	 * Reads display values against the schema, dropping invalid ones.
	 *
	 * @param mixed                  $raw      Stored values.
	 * @param array<string, Setting> $schema   Display settings definitions.
	 * @param string|null            $preset   The preset the values belong to, or null for the site-wide settings.
	 * @param list<string>           $problems Problems found, appended to.
	 * @return array<string, string|int|bool>
	 */
	private static function values( mixed $raw, array $schema, ?string $preset, array &$problems ): array {
		$values = array();

		foreach ( is_array( $raw ) ? $raw : array() as $key => $value ) {
			$setting    = is_string( $key ) ? ( $schema[ $key ] ?? null ) : null;
			$normalised = $setting?->normalise( $value );

			if ( null === $setting || null === $normalised ) {
				$setting_name = is_string( $key ) ? mb_substr( $key, 0, 40 ) : '?';
				// Whole sentences, so translators never see fragments (code review CR-34).
				$problems[] = null === $preset
					? sprintf(
						/* translators: %s: setting name. */
						__( 'The saved value for "%s" in the site-wide display settings is invalid, so it has been ignored.', 'sprocketry-routes' ),
						$setting_name
					)
					: sprintf(
						/* translators: 1: setting name, 2: preset name. */
						__( 'The saved value for "%1$s" in preset "%2$s" is invalid, so it has been ignored.', 'sprocketry-routes' ),
						$setting_name,
						$preset
					);
				continue;
			}

			$values[ $setting->key ] = $normalised;
		}

		return $values;
	}

	/**
	 * Reads the presets, dropping invalid ones and invalid values.
	 *
	 * @param mixed                  $raw      Stored presets.
	 * @param array<string, Setting> $schema   Display settings definitions.
	 * @param list<string>           $problems Problems found, appended to.
	 * @return array<string, Preset>
	 */
	private static function presets( mixed $raw, array $schema, array &$problems ): array {
		$presets = array();

		foreach ( is_array( $raw ) ? $raw : array() as $name => $entry ) {
			$description = is_array( $entry ) ? ( $entry['description'] ?? '' ) : null;

			if ( ! is_string( $name ) || null !== FieldRules::identifier_problem( $name ) || ! is_string( $description ) || null !== FieldRules::text_problem( $description, FieldRules::DESCRIPTION_MAX, false ) ) {
				$problems[] = sprintf(
					/* translators: %s: preset name. */
					__( 'The saved preset "%s" is damaged and has been ignored.', 'sprocketry-routes' ),
					is_string( $name ) ? mb_substr( $name, 0, 40 ) : '?'
				);
				continue;
			}

			$values = self::values( $entry['values'] ?? array(), $schema, $name, $problems );

			$presets[ $name ] = new Preset( $name, $description, $values );
		}

		return $presets;
	}

	/**
	 * Reads the reduction tolerances.
	 *
	 * @param mixed        $raw      Stored tolerances.
	 * @param list<string> $problems Problems found, appended to.
	 * @return array{float, float} Sideways and elevation tolerances.
	 */
	private static function tolerances( mixed $raw, array &$problems ): array {
		$raw       = is_array( $raw ) ? $raw : array();
		$lateral   = array_key_exists( 'lateral', $raw ) ? FieldRules::tolerance( $raw['lateral'] ) : SiteSettings::DEFAULT_LATERAL;
		$elevation = array_key_exists( 'elevation', $raw ) ? FieldRules::tolerance( $raw['elevation'] ) : SiteSettings::DEFAULT_ELEVATION;

		if ( null === $lateral || null === $elevation ) {
			$problems[] = __( 'The saved point reduction defaults are invalid, so the built-in ones are being used.', 'sprocketry-routes' );
		}

		return array( $lateral ?? SiteSettings::DEFAULT_LATERAL, $elevation ?? SiteSettings::DEFAULT_ELEVATION );
	}
}
