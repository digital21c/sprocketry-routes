<?php
/**
 * One map tile provider.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tiles;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * A tile provider: one of the three built in, or one added on the settings
 * page (settings release design note, section 2C). Values are already
 * validated when a Provider exists.
 */
final class Provider {

	/**
	 * Creates a provider.
	 *
	 * @param string $key         Identifier used in settings and the `tiles` attribute (lowercase, digits, hyphens).
	 * @param string $label       Name shown in the layer switcher.
	 * @param string $url         Tile URL template with {z}, {x}, {y} and optionally {s}, {r} and {apikey}.
	 * @param string $attribution Required credit; may contain links.
	 * @param int    $max_zoom    Highest zoom level, 1–22.
	 * @param string $api_key     API key substituted for {apikey}, or an empty string.
	 * @param bool   $enabled     Whether maps offer this provider.
	 * @param bool   $builtin     Whether this is one of the three built-in providers.
	 */
	public function __construct(
		public readonly string $key,
		public readonly string $label,
		public readonly string $url,
		public readonly string $attribution,
		public readonly int $max_zoom,
		public readonly string $api_key,
		public readonly bool $enabled,
		public readonly bool $builtin
	) {}

	/**
	 * A copy with a different enabled state.
	 *
	 * @param bool $enabled Whether maps offer the provider.
	 * @return self
	 */
	public function with_enabled( bool $enabled ): self {
		return new self( $this->key, $this->label, $this->url, $this->attribution, $this->max_zoom, $this->api_key, $enabled, $this->builtin );
	}

	/**
	 * The provider as the browser needs it, with the API key filled in.
	 *
	 * The key is visible in page source by necessity: tile requests come from
	 * visitors' browsers. The settings page tells the administrator to restrict
	 * the key to the blog's address.
	 *
	 * @return array{label: string, url: string, attribution: string, maxZoom: int}
	 */
	public function for_browser(): array {
		return array(
			'label'       => $this->label,
			'url'         => str_replace( '{apikey}', rawurlencode( $this->api_key ), $this->url ),
			'attribution' => $this->attribution,
			'maxZoom'     => $this->max_zoom,
		);
	}

	/**
	 * The API key masked for display, e.g. "••••••a1b2" for a key of 16 or more characters.
	 *
	 * @return string Masked key, or an empty string if there is none.
	 */
	public function masked_key(): string {
		if ( '' === $this->api_key ) {
			return '';
		}

		// At most a quarter of the key, and never more than four characters,
		// so a short key is never shown in full (code review CR-23).
		$shown = min( 4, intdiv( strlen( $this->api_key ), 4 ) );

		return str_repeat( '•', 6 ) . ( $shown > 0 ? substr( $this->api_key, -$shown ) : '' );
	}
}
