<?php
/**
 * The GPX Files admin page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Rest\UploadController;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\TrackPayloadReader;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Upload page and library list (upload release design note, part A).
 *
 * The server renders the page's structure, labels and the library table;
 * the browser module (assets/js/admin/upload-page.js) reads the chosen file,
 * shows the preview and sends the reduced track to the REST endpoint.
 */
final class GpxFilesPage {

	/**
	 * Admin page slug.
	 */
	public const SLUG = 'sprocketry-routes-files';

	/**
	 * Capability needed to see and use the page.
	 */
	public const CAPABILITY = 'edit_others_posts';

	/**
	 * Hook suffix WordPress assigned to the page, used to load assets only there.
	 *
	 * @var string
	 */
	private string $hook_suffix = '';

	/**
	 * Creates the page.
	 *
	 * @param \Closure(): Library            $library    Creates the GPX library.
	 * @param \Closure(): HtaccessProtection $protection Creates the folder protection.
	 * @param \Closure(): SiteSettings       $site       Loads the site-wide settings.
	 * @param Assets                         $assets     Script and style registry.
	 */
	public function __construct(
		private readonly \Closure $library,
		private readonly \Closure $protection,
		private readonly \Closure $site,
		private readonly Assets $assets
	) {}

	/**
	 * Adds the menu item. Hooked to admin_menu.
	 */
	public function add_menu(): void {
		$suffix = add_menu_page(
			__( 'GPX Files', 'sprocketry-routes' ),
			__( 'GPX Files', 'sprocketry-routes' ),
			self::CAPABILITY,
			self::SLUG,
			array( $this, 'render' ),
			'dashicons-location-alt',
			50
		);

		$this->hook_suffix = $suffix;
	}

	/**
	 * Loads the page's scripts and styles on this page only. Hooked to admin_enqueue_scripts.
	 *
	 * @param string $hook_suffix Current admin page.
	 */
	public function enqueue( string $hook_suffix ): void {
		if ( '' !== $this->hook_suffix && $hook_suffix === $this->hook_suffix ) {
			$this->assets->enqueue_admin();
		}
	}

	/**
	 * Prints the page.
	 */
	public function render(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to manage GPX files.', 'sprocketry-routes' ), 403 );
		}

		// Keep the folder protection in place every time the page opens.
		( $this->protection )()->ensure();

		$library    = ( $this->library )();
		$categories = array();
		$first_file = null;

		foreach ( get_categories( array( 'hide_empty' => false ) ) as $term ) {
			$files        = $library->files_in( $term->slug );
			$first_file ??= $files[0] ?? null;
			$categories[] = array(
				'term'  => $term,
				'files' => $files,
			);
		}

		echo '<div class="wrap spr-routes-admin">';
		printf( '<h1>%s</h1>', esc_html__( 'GPX Files', 'sprocketry-routes' ) );
		$this->render_upload();
		$this->render_protection();
		$this->render_library( $library, $categories );
		printf(
			'<script type="application/json" class="spr-routes-admin__config">%s</script>',
			wp_json_encode( $this->config( $categories, $library, $first_file ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE )
		);
		echo '</div>';
	}

	/**
	 * Configuration for the browser module.
	 *
	 * @param list<array{term: \WP_Term, files: list<GpxFile>}> $categories Categories and their files.
	 * @param Library                                           $library    The library.
	 * @param GpxFile|null                                      $first_file A file to test the protection with.
	 * @return array<string, mixed>
	 */
	private function config( array $categories, Library $library, ?GpxFile $first_file ): array {
		$list = array();

		foreach ( $categories as $category ) {
			$existing = array();

			foreach ( $category['files'] as $file ) {
				$existing[ $file->file_name ] = array(
					'size'     => (string) size_format( $file->bytes, 1 ),
					'modified' => self::date( $file->modified ),
				);
			}

			$list[] = array(
				'slug'  => $category['term']->slug,
				'name'  => $category['term']->name,
				'files' => (object) $existing,
			);
		}

		$site  = ( $this->site )();
		$tiles = array();

		foreach ( $site->enabled_providers() as $provider ) {
			$tiles[ $provider->key ] = $provider->for_browser();
		}

		return array(
			'restUrl'    => rest_url( UploadController::NAMESPACE . UploadController::ROUTE ),
			'nonce'      => wp_create_nonce( 'wp_rest' ),
			'categories' => $list,
			'limits'     => array(
				'maxBytes'  => Library::MAX_BYTES,
				'maxPoints' => TrackPayloadReader::MAX_POINTS,
			),
			'tiles'      => $tiles,
			'tile'       => $site->value( 'tiles' ),
			'tolerances' => array(
				'lateral'   => $site->lateral,
				'elevation' => $site->elevation,
			),
			'probe'      => array(
				'fileUrl'   => $first_file?->url,
				'folderUrl' => $library->folder_url(),
			),
			'locale'     => str_replace( '_', '-', get_user_locale() ),
			'strings'    => Strings::for_admin(),
		);
	}

	/**
	 * Formats a time in the site's date and time format.
	 *
	 * @param int $timestamp Unix timestamp.
	 * @return string Date and time.
	 */
	private static function date( int $timestamp ): string {
		$date = get_option( 'date_format' );
		$time = get_option( 'time_format' );

		return (string) wp_date( ( is_string( $date ) ? $date : 'Y-m-d' ) . ' ' . ( is_string( $time ) ? $time : 'H:i' ), $timestamp );
	}

	/**
	 * Prints the upload section. The browser module fills in the dynamic parts.
	 */
	private function render_upload(): void {
		?>
		<section class="spr-routes-admin__section" aria-labelledby="spr-routes-upload-heading">
			<h2 id="spr-routes-upload-heading"><?php esc_html_e( 'Upload a track', 'sprocketry-routes' ); ?></h2>
			<p>
				<label for="spr-routes-file"><?php esc_html_e( 'GPX file', 'sprocketry-routes' ); ?></label><br>
				<input type="file" id="spr-routes-file" accept=".gpx,application/gpx+xml">
			</p>
			<p class="spr-routes-admin__problem" role="alert" hidden></p>
			<div class="spr-routes-admin__options" hidden>
				<p>
					<label for="spr-routes-category"><?php esc_html_e( 'Category', 'sprocketry-routes' ); ?></label><br>
					<select id="spr-routes-category"></select>
				</p>
				<p>
					<label for="spr-routes-file-name"><?php esc_html_e( 'File name', 'sprocketry-routes' ); ?></label><br>
					<input type="text" id="spr-routes-file-name" class="regular-text" maxlength="<?php echo esc_attr( (string) NameRules::MAX_FILE_NAME_LENGTH ); ?>" aria-describedby="spr-routes-file-name-problem">
					<span id="spr-routes-file-name-problem" class="spr-routes-admin__field-problem"></span>
				</p>
				<p>
					<label for="spr-routes-track-name"><?php esc_html_e( 'Track name', 'sprocketry-routes' ); ?></label><br>
					<input type="text" id="spr-routes-track-name" class="regular-text" maxlength="<?php echo esc_attr( (string) NameRules::MAX_TRACK_NAME_LENGTH ); ?>" aria-describedby="spr-routes-track-name-problem">
					<span id="spr-routes-track-name-problem" class="spr-routes-admin__field-problem"></span>
				</p>
				<fieldset>
					<legend><?php esc_html_e( 'Point reduction tolerances (0.5–50 m)', 'sprocketry-routes' ); ?></legend>
					<label for="spr-routes-lateral"><?php esc_html_e( 'Sideways (m)', 'sprocketry-routes' ); ?></label>
					<input type="number" id="spr-routes-lateral" min="0.5" max="50" step="0.5">
					<label for="spr-routes-elevation"><?php esc_html_e( 'Elevation (m)', 'sprocketry-routes' ); ?></label>
					<input type="number" id="spr-routes-elevation" min="0.5" max="50" step="0.5">
					<span class="spr-routes-admin__field-problem spr-routes-admin__tolerance-problem"></span>
				</fieldset>
				<p>
					<input type="checkbox" id="spr-routes-remove-times" checked aria-describedby="spr-routes-remove-times-hint">
					<label for="spr-routes-remove-times"><?php esc_html_e( 'Remove timestamps (the date and time of each point)', 'sprocketry-routes' ); ?></label><br>
					<span id="spr-routes-remove-times-hint" class="description"><?php esc_html_e( 'Recommended for privacy: the saved file then shows the route but not when you rode it, and posts show no duration. The file name and track name are not changed, so check that they do not give the date away.', 'sprocketry-routes' ); ?></span><br>
					<span class="spr-routes-admin__no-times" hidden><?php esc_html_e( 'This file has no timestamps.', 'sprocketry-routes' ); ?></span>
				</p>
			</div>
			<div class="spr-routes-admin__preview" hidden>
				<h3><?php esc_html_e( 'Before and after', 'sprocketry-routes' ); ?></h3>
				<div class="spr-routes-admin__map"></div>
				<div class="spr-routes-admin__chart"></div>
				<table class="widefat striped spr-routes-admin__comparison">
					<thead>
						<tr>
							<td></td>
							<th scope="col"><?php esc_html_e( 'Original', 'sprocketry-routes' ); ?></th>
							<th scope="col"><?php esc_html_e( 'Reduced', 'sprocketry-routes' ); ?></th>
							<th scope="col"><?php esc_html_e( 'Change', 'sprocketry-routes' ); ?></th>
						</tr>
					</thead>
					<tbody></tbody>
				</table>
				<h3><?php esc_html_e( 'Checks', 'sprocketry-routes' ); ?></h3>
				<ul class="spr-routes-admin__checks"></ul>
				<div class="spr-routes-admin__warnings"></div>
				<p class="spr-routes-admin__replace" hidden>
					<input type="checkbox" id="spr-routes-replace">
					<label for="spr-routes-replace"></label>
				</p>
				<p>
					<button type="button" class="button button-primary spr-routes-admin__save" disabled><?php esc_html_e( 'Save to library', 'sprocketry-routes' ); ?></button>
				</p>
				<div class="spr-routes-admin__result" role="status"></div>
			</div>
		</section>
		<?php
	}

	/**
	 * Prints the folder protection status; the browser module checks it.
	 */
	private function render_protection(): void {
		?>
		<section class="spr-routes-admin__section" aria-labelledby="spr-routes-protection-heading">
			<h2 id="spr-routes-protection-heading"><?php esc_html_e( 'GPX folder protection', 'sprocketry-routes' ); ?></h2>
			<p class="spr-routes-admin__protection" role="status"><?php esc_html_e( 'Checking…', 'sprocketry-routes' ); ?></p>
		</section>
		<?php
	}

	/**
	 * Prints the read-only library list.
	 *
	 * @param Library                                           $library    The library.
	 * @param list<array{term: \WP_Term, files: list<GpxFile>}> $categories Categories and their files.
	 */
	private function render_library( Library $library, array $categories ): void {
		echo '<section class="spr-routes-admin__section" aria-labelledby="spr-routes-library-heading">';
		printf( '<h2 id="spr-routes-library-heading">%s</h2>', esc_html__( 'Library', 'sprocketry-routes' ) );

		$shown = false;

		foreach ( $categories as $category ) {
			if ( array() === $category['files'] ) {
				continue;
			}

			$shown = true;
			$term  = $category['term'];

			printf( '<h3>%s</h3>', esc_html( $term->name ) );
			echo '<table class="widefat striped spr-routes-admin__library"><thead><tr>';

			foreach ( array( __( 'File', 'sprocketry-routes' ), __( 'Size', 'sprocketry-routes' ), __( 'Modified', 'sprocketry-routes' ), __( 'Points', 'sprocketry-routes' ), __( 'Shortcode', 'sprocketry-routes' ) ) as $heading ) {
				printf( '<th scope="col">%s</th>', esc_html( $heading ) );
			}

			echo '</tr></thead><tbody>';

			foreach ( $category['files'] as $file ) {
				printf(
					'<tr><td><a href="%1$s" download="%2$s">%3$s</a></td><td>%4$s</td><td>%5$s</td><td>%6$s</td><td><button type="button" class="button spr-routes-admin__copy" data-shortcode="%7$s">%8$s</button></td></tr>',
					esc_url( $file->url ),
					esc_attr( $file->file_name ),
					esc_html( $file->file_name ),
					esc_html( (string) size_format( $file->bytes, 1 ) ),
					esc_html( self::date( $file->modified ) ),
					esc_html( number_format_i18n( $library->point_count( $term->slug, $file->file_name ) ) ),
					esc_attr( NameRules::minimal_shortcode( $term->name, $term->slug, $file->file_name ) ),
					esc_html__( 'Copy shortcode', 'sprocketry-routes' )
				);
			}

			echo '</tbody></table>';
		}

		if ( ! $shown ) {
			printf( '<p>%s</p>', esc_html__( 'There are no GPX files yet.', 'sprocketry-routes' ) );
		}

		echo '</section>';
	}
}
