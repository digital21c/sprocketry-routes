<?php
/**
 * Builds the HTML for one viewer.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rendering;

use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Settings\Resolved;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Produces the viewer's server-side HTML.
 *
 * The server renders everything that works without JavaScript: the title,
 * the download link and the statistics labels. The browser module then fills
 * in the map, chart and figures. All values are escaped at output, and the
 * configuration travels as a JSON data block, never as inline code.
 */
final class ViewerRenderer {

	/**
	 * Flags that make JSON safe inside a <script type="application/json">
	 * block. Every page's data block uses them (code review CR-29).
	 */
	public const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

	/**
	 * Renders a working viewer.
	 *
	 * @param GpxFile                                                                             $file      The file to show.
	 * @param Resolved                                                                            $settings  Effective settings.
	 * @param array<string, array{label: string, url: string, attribution: string, maxZoom: int}> $tiles Enabled tile providers by key, in switcher order.
	 * @param string                                                                              $id        Unique HTML id for this viewer.
	 * @param bool                                                                                $is_editor Whether the current user may see editor notices.
	 * @param list<string>                                                                        $notices   Editor notices (already translated).
	 * @param string                                                                              $locale    BCP 47 language tag for number formatting, e.g. "en-AU".
	 * @return string HTML.
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	public function render( GpxFile $file, Resolved $settings, array $tiles, string $id, bool $is_editor, array $notices, string $locale ): string {
		$config = array(
			'file'     => array(
				'url'   => $file->url,
				'title' => $file->title,
			),
			'settings' => array(
				'color'            => $settings->string( 'color' ),
				'width'            => $settings->integer( 'width' ),
				'mapHeight'        => $settings->integer( 'map-height' ),
				'tiles'            => $settings->string( 'tiles' ),
				'distanceUnit'     => $settings->string( 'distance-unit' ),
				'elevationUnit'    => $settings->string( 'elevation-unit' ),
				'minElevationSpan' => $settings->integer( 'min-elevation-span' ),
				'chart'            => $settings->switch( 'chart' ),
				'stats'            => $settings->switch( 'stats' ),
				'download'         => $settings->switch( 'download' ),
				'markers'          => $settings->string( 'markers' ),
				'scroll'           => $settings->string( 'scroll' ),
				'gradient'         => $settings->switch( 'gradient' ),
				'gradientTrack'    => $settings->switch( 'gradient-track' ),
				'distanceMarkers'  => $settings->switch( 'distance-markers' ),
				'arrows'           => $settings->switch( 'arrows' ),
				'unitSwitch'       => $settings->switch( 'unit-switch' ),
			),
			'tiles'    => $tiles,
			'locale'   => $locale,
			'isEditor' => $is_editor,
			'strings'  => Strings::for_browser(),
		);

		$json = wp_json_encode( $config, self::JSON_FLAGS );

		// Style values as custom properties, so the theme's CSS can adjust them too (CLAUDE.md, "Settings").
		$html  = sprintf(
			'<div class="spr-routes-viewer" id="%1$s" style="--spr-routes-map-height:%2$dpx;--spr-routes-track-color:%3$s;--spr-routes-track-width:%4$dpx">',
			esc_attr( $id ),
			$settings->integer( 'map-height' ),
			esc_attr( $settings->string( 'color' ) ),
			$settings->integer( 'width' )
		);
		$html .= $this->notices( $is_editor, $notices );
		$html .= '<div class="spr-routes-viewer__map"></div>';
		$html .= $this->header( $file, $settings->switch( 'download' ) );

		if ( $settings->switch( 'chart' ) ) {
			$html .= '<div class="spr-routes-viewer__chart"></div>';
		}

		if ( $settings->switch( 'stats' ) ) {
			$html .= $this->stats_table();
		}

		$html .= '<script type="application/json" class="spr-routes-viewer__config">' . $json . '</script>';
		$html .= '</div>';

		return $html;
	}

	/**
	 * Renders the box shown instead of a viewer when the file cannot be served.
	 *
	 * @param bool         $is_editor Whether the current user may see editor notices.
	 * @param list<string> $notices   Editor notices explaining why.
	 * @return string HTML.
	 */
	public function render_unavailable( bool $is_editor, array $notices ): string {
		return '<div class="spr-routes-viewer spr-routes-viewer--unavailable">'
			. $this->notices( $is_editor, $notices )
			. '<p class="spr-routes-viewer__message">' . esc_html( Strings::unavailable() ) . '</p>'
			. '</div>';
	}

	/**
	 * Renders list mode: download links for a category's GPX files (upload
	 * release design note, part C). No scripts are needed.
	 *
	 * @param list<GpxFile> $files     Files, already sorted.
	 * @param bool          $is_editor Whether the current user may see editor notices.
	 * @param list<string>  $notices   Editor notices.
	 * @return string HTML; only the notices (for editors) when there are no files.
	 */
	public function render_list( array $files, bool $is_editor, array $notices ): string {
		$html = $this->notices( $is_editor, $notices );

		if ( array() === $files ) {
			return $html;
		}

		$html .= '<ul class="spr-routes-list">';

		foreach ( $files as $file ) {
			$html .= sprintf(
				'<li class="spr-routes-list__item"><a class="spr-routes-list__link" href="%1$s" download="%2$s">%3$s</a></li>',
				esc_url( $file->url ),
				esc_attr( $file->file_name ),
				esc_html( $file->title )
			);
		}

		return $html . '</ul>';
	}

	/**
	 * Renders editor notices on their own (used where no viewer is shown).
	 *
	 * @param bool         $is_editor Whether the current user may see editor notices.
	 * @param list<string> $notices   Editor notices.
	 * @return string HTML, or an empty string for readers.
	 */
	public function notices( bool $is_editor, array $notices ): string {
		if ( ! $is_editor || array() === $notices ) {
			return '';
		}

		$items = '';
		foreach ( $notices as $notice ) {
			$items .= '<li>' . esc_html( $notice ) . '</li>';
		}

		return '<div class="spr-routes-notice" role="note">'
			. '<p class="spr-routes-notice__title">' . esc_html( Strings::editors_only() ) . '</p>'
			. '<ul class="spr-routes-notice__list">' . $items . '</ul>'
			. '</div>';
	}

	/**
	 * Renders the title and the download link, which work without JavaScript.
	 *
	 * @param GpxFile $file     The file.
	 * @param bool    $download Whether to show the download link.
	 * @return string HTML.
	 */
	private function header( GpxFile $file, bool $download ): string {
		$html  = '<div class="spr-routes-viewer__header">';
		$html .= '<span class="spr-routes-viewer__title">' . esc_html( $file->title ) . '</span>';

		if ( $download ) {
			$html .= sprintf(
				'<a class="spr-routes-viewer__download" href="%1$s" download="%2$s">%3$s</a>',
				esc_url( $file->url ),
				esc_attr( $file->file_name ),
				esc_html__( 'Download GPX', 'sprocketry-routes' )
			);
		}

		return $html . '</div>';
	}

	/**
	 * Renders the statistics table with placeholders the browser fills in.
	 *
	 * @return string HTML.
	 */
	private function stats_table(): string {
		$rows = array(
			'name'          => __( 'Name', 'sprocketry-routes' ),
			'distance'      => __( 'Distance', 'sprocketry-routes' ),
			'min-elevation' => __( 'Minimum elevation', 'sprocketry-routes' ),
			'max-elevation' => __( 'Maximum elevation', 'sprocketry-routes' ),
			'gain'          => __( 'Elevation gain', 'sprocketry-routes' ),
			'loss'          => __( 'Elevation loss', 'sprocketry-routes' ),
			'duration'      => __( 'Duration', 'sprocketry-routes' ),
		);

		$html = '<table class="spr-routes-viewer__stats"><tbody>';
		foreach ( $rows as $key => $label ) {
			$html .= sprintf(
				'<tr><th scope="row">%1$s</th><td data-stat="%2$s">—</td></tr>',
				esc_html( $label ),
				esc_attr( $key )
			);
		}

		return $html . '</tbody></table>';
	}
}
