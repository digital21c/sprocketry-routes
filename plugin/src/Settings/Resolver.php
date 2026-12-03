<?php
/**
 * Resolves the effective settings for one viewer.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Applies the settings layers: built-in default, then the site-wide value,
 * then the preset the shortcode names, then the shortcode's own attribute
 * (CLAUDE.md, "Settings"; settings release design note, section 1).
 *
 * Settings are resolved on every render and never written back, so a change
 * on the settings page reaches every post at once. An invalid shortcode value
 * is ignored in favour of the layer below and reported as a Problem for
 * editors. Site-wide values and presets are validated when they are read
 * (see Store), so they are already valid here.
 */
final class Resolver {

	/**
	 * Shortcode attributes that are not display options.
	 */
	private const OTHER_ATTRIBUTES = array( 'category', 'gpx-file', 'preset' );

	/**
	 * Resolves settings from the site-wide settings and a shortcode's attributes.
	 *
	 * @param SiteSettings          $site       Site-wide settings, providers and presets.
	 * @param array<string, string> $attributes Shortcode attributes, keys already lowercased by WordPress.
	 * @return Resolved
	 */
	public function resolve( SiteSettings $site, array $attributes ): Resolved {
		$problems = array();
		$preset   = $this->preset( $site, $attributes, $problems );
		$values   = array();

		foreach ( $site->schema() as $key => $setting ) {
			$value = $site->display[ $key ] ?? $setting->default_value;
			$value = $preset?->values[ $key ] ?? $value;

			if ( array_key_exists( $key, $attributes ) ) {
				$from_shortcode = $setting->normalise( $attributes[ $key ] );

				if ( null === $from_shortcode ) {
					// The message names the layer actually used (code review CR-34).
					$problems[] = new Problem(
						null !== $preset && array_key_exists( $key, $preset->values )
							? sprintf(
								/* translators: 1: attribute name, 2: value given, 3: description of allowed values, 4: preset name. */
								__( 'The shortcode attribute %1$s="%2$s" is not valid (expected %3$s), so the value from preset "%4$s" is being used.', 'sprocketry-routes' ),
								$key,
								self::shorten( $attributes[ $key ] ),
								$setting->allowed_values(),
								$preset->name
							)
							: sprintf(
								/* translators: 1: attribute name, 2: value given, 3: description of allowed values. */
								__( 'The shortcode attribute %1$s="%2$s" is not valid (expected %3$s), so the site-wide value is being used.', 'sprocketry-routes' ),
								$key,
								self::shorten( $attributes[ $key ] ),
								$setting->allowed_values()
							)
					);
				} else {
					$value = $from_shortcode;
				}
			}

			$values[ $key ] = $value;
		}

		foreach ( array_keys( $attributes ) as $name ) {
			if ( ! array_key_exists( $name, $values ) && ! in_array( $name, self::OTHER_ATTRIBUTES, true ) ) {
				$problems[] = new Problem(
					sprintf(
						/* translators: %s: attribute name. */
						__( 'The shortcode attribute "%s" is not recognised and has been ignored. Check its spelling.', 'sprocketry-routes' ),
						self::shorten( $name )
					)
				);
			}
		}

		return new Resolved( $values, $problems );
	}

	/**
	 * Finds the preset a shortcode names, reporting an unknown one.
	 *
	 * @param SiteSettings          $site       Site-wide settings.
	 * @param array<string, string> $attributes Shortcode attributes.
	 * @param list<Problem>         $problems   Problems found, appended to.
	 * @return Preset|null The preset, or null if none is named or it does not exist.
	 */
	private function preset( SiteSettings $site, array $attributes, array &$problems ): ?Preset {
		if ( ! array_key_exists( 'preset', $attributes ) ) {
			return null;
		}

		$name   = strtolower( trim( $attributes['preset'] ) );
		$preset = $site->presets[ $name ] ?? null;

		if ( null === $preset ) {
			$problems[] = new Problem(
				sprintf(
					/* translators: %s: preset name given in the shortcode. */
					__( 'The preset "%s" does not exist, so the site-wide settings are being used. Check its spelling, or add it under Settings → Sprocketry Routes.', 'sprocketry-routes' ),
					self::shorten( $attributes['preset'] )
				)
			);
		}

		return $preset;
	}

	/**
	 * Shortens a user-supplied value for display in a message.
	 *
	 * @param string $value Raw value.
	 * @return string At most 60 characters.
	 */
	private static function shorten( string $value ): string {
		return mb_strlen( $value ) > 60 ? mb_substr( $value, 0, 57 ) . '…' : $value;
	}
}
