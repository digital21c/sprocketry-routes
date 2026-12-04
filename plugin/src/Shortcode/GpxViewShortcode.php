<?php
/**
 * The [gpx-view] shortcode.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Rendering\Format;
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
	 * @param MapInspector          $inspector Decides what each shortcode shows.
	 * @param ViewerRenderer        $renderer  Builds the HTML.
	 * @param Assets                $assets    Enqueues scripts and styles.
	 * @param \Closure(): bool      $is_editor Whether the current user may see editor notices.
	 * @param \Closure(): string    $next_id   Returns a unique HTML id for each viewer.
	 * @param \Closure(): RidePosts $ride_posts Creates the finder of each ride's post, for Trip overview maps.
	 */
	public function __construct(
		private readonly MapInspector $inspector,
		private readonly ViewerRenderer $renderer,
		private readonly Assets $assets,
		private readonly \Closure $is_editor,
		private readonly \Closure $next_id,
		private readonly \Closure $ride_posts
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
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	public function render( mixed $attributes ): string {
		$inspection = $this->inspector->inspect( $attributes );
		$is_editor  = ( $this->is_editor )();

		if ( Inspection::KIND_BARE === $inspection->kind ) {
			return $this->renderer->notices( $is_editor, $inspection->notes );
		}

		if ( Inspection::KIND_LIST === $inspection->kind ) {
			return $this->render_overview( $inspection, $is_editor );
		}

		if ( null === $inspection->file || null === $inspection->settings || null === $inspection->site ) {
			return $this->renderer->render_unavailable( $is_editor, $inspection->errors );
		}

		$this->assets->enqueue_viewer();

		return $this->renderer->render(
			$inspection->file,
			$inspection->settings,
			$inspection->site->browser_tiles(),
			( $this->next_id )(),
			$is_editor,
			$inspection->warnings,
			Format::language_tag( get_locale() )
		);
	}

	/**
	 * Renders a Trip overview map, or only the editor notices when there is
	 * nothing for readers to see (trip overview design note).
	 *
	 * @param Inspection $inspection The shortcode's inspection.
	 * @param bool       $is_editor  Whether the current user may see editor notices.
	 * @return string HTML.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	private function render_overview( Inspection $inspection, bool $is_editor ): string {
		if ( null === $inspection->settings || null === $inspection->site || array() === $inspection->files ) {
			return $this->renderer->notices( $is_editor, array( ...$inspection->errors, ...$inspection->warnings, ...$inspection->notes ) );
		}

		$this->assets->enqueue_viewer();
		$post_id = get_the_ID();

		return $this->renderer->render_overview(
			$inspection->files,
			( $this->ride_posts )()->for_files( $inspection->files, is_int( $post_id ) ? $post_id : 0 ),
			$inspection->settings,
			$inspection->site->browser_tiles(),
			( $this->next_id )(),
			$is_editor,
			array( ...$inspection->warnings, ...$inspection->notes ),
			Format::language_tag( get_locale() )
		);
	}
}
