<?php
/**
 * The site-wide settings.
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
 * Everything on the settings page, already validated: display defaults,
 * point reduction defaults, map providers and presets. Immutable; the
 * with_*() methods return changed copies for the settings page to save.
 */
final class SiteSettings {

	/**
	 * Built-in sideways tolerance, in metres, as in GPX Viewer.
	 */
	public const DEFAULT_LATERAL = 8.0;

	/**
	 * Built-in elevation tolerance, in metres, as in GPX Viewer.
	 */
	public const DEFAULT_ELEVATION = 4.0;

	/**
	 * Creates the settings.
	 *
	 * @param array<string, string|int|bool> $display   Display options set site-wide; any others use the built-in default.
	 * @param float                          $lateral   Default sideways tolerance, in metres.
	 * @param float                          $elevation Default elevation tolerance, in metres.
	 * @param list<Provider>                 $providers Built-in providers first, then added ones.
	 * @param array<string, Preset>          $presets   Presets by name.
	 * @param list<string>                   $problems  Problems found in the stored settings, for administrators.
	 */
	public function __construct(
		public readonly array $display,
		public readonly float $lateral,
		public readonly float $elevation,
		public readonly array $providers,
		public readonly array $presets,
		public readonly array $problems = array()
	) {}

	/**
	 * The settings before anything has been saved.
	 *
	 * @return self
	 */
	public static function defaults(): self {
		return new self( array(), self::DEFAULT_LATERAL, self::DEFAULT_ELEVATION, Providers::builtins(), array() );
	}

	/**
	 * The providers maps offer, in order.
	 *
	 * @return list<Provider>
	 */
	public function enabled_providers(): array {
		return array_values( array_filter( $this->providers, static fn ( Provider $provider ): bool => $provider->enabled ) );
	}

	/**
	 * The providers maps offer, as the browser needs them, by key in
	 * switcher order. Shared by the maps and the GPX Files page preview
	 * (code review CR-29).
	 *
	 * @return array<string, array{label: string, url: string, attribution: string, maxZoom: int}>
	 */
	public function browser_tiles(): array {
		$tiles = array();

		foreach ( $this->enabled_providers() as $provider ) {
			$tiles[ $provider->key ] = $provider->for_browser();
		}

		return $tiles;
	}

	/**
	 * Keys of the providers maps offer.
	 *
	 * @return list<string>
	 */
	public function enabled_provider_keys(): array {
		return array_map( static fn ( Provider $provider ): string => $provider->key, $this->enabled_providers() );
	}

	/**
	 * Finds a provider by key.
	 *
	 * @param string $key Provider key.
	 * @return Provider|null
	 */
	public function provider( string $key ): ?Provider {
		foreach ( $this->providers as $provider ) {
			if ( $provider->key === $key ) {
				return $provider;
			}
		}

		return null;
	}

	/**
	 * The display settings definitions for these settings: the `tiles`
	 * setting accepts only enabled providers.
	 *
	 * @return array<string, Setting>
	 */
	public function schema(): array {
		return Schema::settings( $this->enabled_provider_keys() );
	}

	/**
	 * The site-wide value of a display setting: the saved one, or else the built-in default.
	 *
	 * @param string $key Setting key.
	 * @return string|int|bool
	 * @throws \LogicException If the setting does not exist.
	 */
	public function value( string $key ): string|int|bool {
		$setting = $this->schema()[ $key ] ?? null;

		if ( null === $setting ) {
			throw new \LogicException( esc_html( "Unknown setting {$key}." ) );
		}

		return $this->display[ $key ] ?? $setting->default_value;
	}

	/**
	 * A copy with different display defaults.
	 *
	 * Values equal to the built-in default are not kept, so that "use the
	 * built-in default" stays the stored meaning and Restore built-in
	 * defaults is simply an empty set.
	 *
	 * @param array<string, string|int|bool> $display Display options set site-wide (already valid).
	 * @return self
	 */
	public function with_display( array $display ): self {
		$schema = $this->schema();
		$kept   = array();

		foreach ( $display as $key => $value ) {
			if ( isset( $schema[ $key ] ) && $schema[ $key ]->default_value !== $value ) {
				$kept[ $key ] = $value;
			}
		}

		return new self( $kept, $this->lateral, $this->elevation, $this->providers, $this->presets );
	}

	/**
	 * A copy with different reduction defaults.
	 *
	 * @param float $lateral   Sideways tolerance, in metres.
	 * @param float $elevation Elevation tolerance, in metres.
	 * @return self
	 */
	public function with_tolerances( float $lateral, float $elevation ): self {
		return new self( $this->display, $lateral, $elevation, $this->providers, $this->presets );
	}

	/**
	 * A copy with different providers.
	 *
	 * @param list<Provider> $providers Providers.
	 * @return self
	 */
	public function with_providers( array $providers ): self {
		return new self( $this->display, $this->lateral, $this->elevation, $providers, $this->presets );
	}

	/**
	 * A copy with different presets.
	 *
	 * @param array<string, Preset> $presets Presets by name.
	 * @return self
	 */
	public function with_presets( array $presets ): self {
		return new self( $this->display, $this->lateral, $this->elevation, $this->providers, $presets );
	}
}
