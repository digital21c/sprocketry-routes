<?php
/**
 * The [gpx-view] shortcode.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Rendering\ViewerRenderer;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Handles [gpx-view], keeping GPX Viewer's shortcode working
 * (CLAUDE.md, "Backward compatibility contract").
 *
 * Public pages are read-only: this handler reads only its own attributes,
 * never request parameters, cookies or form data.
 */
final class GpxViewShortcode {

	/**
	 * Shortcode tag, unchanged from GPX Viewer.
	 */
	public const TAG = 'gpx-view';

	/**
	 * Creates the handler.
	 *
	 * @param MapInspector       $inspector Decides what each shortcode shows.
	 * @param ViewerRenderer     $renderer  Builds the HTML.
	 * @param Assets             $assets    Enqueues scripts and styles.
	 * @param \Closure(): bool   $is_editor Whether the current user may see editor notices.
	 * @param \Closure(): string $next_id   Returns a unique HTML id for each viewer.
	 */
	public function __construct(
		private readonly MapInspector $inspector,
		private readonly ViewerRenderer $renderer,
		private readonly Assets $assets,
		private readonly \Closure $is_editor,
		private readonly \Closure $next_id
	) {}

	/**
	 * Registers the shortcode with WordPress.
	 */
	public function register(): void {
		add_shortcode( self::TAG, array( $this, 'render' ) );
	}

	/**
	 * Renders one [gpx-view] shortcode.
	 *
	 * @param mixed $attributes Attributes from WordPress: an array, or an empty string when there are none.
	 * @return string HTML.
	 */
	public function render( mixed $attributes ): string {
		$inspection = $this->inspector->inspect( $attributes );
		$is_editor  = ( $this->is_editor )();

		if ( Inspection::KIND_BARE === $inspection->kind ) {
			return $this->renderer->notices( $is_editor, $inspection->notes );
		}

		if ( Inspection::KIND_LIST === $inspection->kind ) {
			// List mode loads no scripts (upload release design note, part C).
			return array() === $inspection->errors
				? $this->renderer->render_list( $inspection->files, $is_editor, $inspection->notes )
				: $this->renderer->notices( $is_editor, $inspection->errors );
		}

		if ( null === $inspection->file || null === $inspection->settings || null === $inspection->site ) {
			return $this->renderer->render_unavailable( $is_editor, $inspection->errors );
		}

		$tiles = array();

		foreach ( $inspection->site->enabled_providers() as $provider ) {
			$tiles[ $provider->key ] = $provider->for_browser();
		}

		$this->assets->enqueue_viewer();

		return $this->renderer->render(
			$inspection->file,
			$inspection->settings,
			$tiles,
			( $this->next_id )(),
			$is_editor,
			$inspection->warnings,
			self::locale()
		);
	}

	/**
	 * The site language as a BCP 47 tag for number formatting.
	 *
	 * @return string E.g. "en-AU"; "en" if the WordPress locale is unusual.
	 */
	private static function locale(): string {
		$tag = str_replace( '_', '-', get_locale() );

		return 1 === preg_match( '/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/', $tag ) ? $tag : 'en';
	}
}
