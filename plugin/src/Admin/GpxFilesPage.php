<?php
/**
 * The GPX Files admin page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Files\FileUsage;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Protection\HtaccessProtection;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Rendering\ViewerRenderer;
use Sprocketry\Routes\Rest\FilesController;
use Sprocketry\Routes\Rest\UploadController;
use Sprocketry\Routes\Settings\FieldRules;
use Sprocketry\Routes\Settings\SiteSettings;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\TrackPayloadReader;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Upload page, library and file management (upload release design note,
 * part A; file management design note).
 *
 * The server renders the page's structure, labels and the library table.
 * In the browser, assets/js/admin/upload-page.js reads the chosen file,
 * shows the preview and sends the reduced track to the upload endpoint, and
 * assets/js/admin/file-actions.js drives rename, move, delete and restore
 * through the file management endpoint.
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
	 * @param \Closure(): Library             $library    Creates the GPX library.
	 * @param \Closure(): HtaccessProtection  $protection Creates the folder protection.
	 * @param \Closure(): SiteSettings        $site       Loads the site-wide settings.
	 * @param Assets                          $assets     Script and style registry.
	 * @param \Closure(): FileUsage           $usage      Creates the finder of posts that use each file.
	 * @param \Closure(): FileManager         $files      Creates the file manager (for the deleted files).
	 * @param \Closure(Library): LibraryTable $table      Creates the library table for a library (SR-53).
	 * @param ShortcodeReference              $reference  The shortcode reference (SR-53).
	 */
	public function __construct(
		private readonly \Closure $library,
		private readonly \Closure $protection,
		private readonly \Closure $site,
		private readonly Assets $assets,
		private readonly \Closure $usage,
		private readonly \Closure $files,
		private readonly \Closure $table,
		private readonly ShortcodeReference $reference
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
	 *
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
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
		self::render_result( FilesController::take_result( get_current_user_id() ) );
		self::render_unfinished( ( $this->files )()->unfinished() );
		$this->render_upload();
		$this->render_protection();
		( $this->table )( $library )->render( $categories, ( $this->usage )()->by_file(), ( $this->files )()->deleted() );
		$this->reference->render( ( $this->site )(), current_user_can( SettingsHandler::CAPABILITY ) );
		printf(
			'<script type="application/json" class="spr-routes-admin__config">%s</script>',
			wp_json_encode( $this->config( $categories, $library, $first_file ), ViewerRenderer::JSON_FLAGS )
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
	 * @throws \LogicException Only if a setting key in this code is misspelt; every key used here exists.
	 */
	private function config( array $categories, Library $library, ?GpxFile $first_file ): array {
		$list = array();

		foreach ( $categories as $category ) {
			$existing = array();

			foreach ( $category['files'] as $file ) {
				$existing[ $file->file_name ] = array(
					'size'     => Format::size( $file->bytes ),
					'modified' => Format::date_time( $file->modified ),
				);
			}

			$list[] = array(
				'slug'  => $category['term']->slug,
				'name'  => $category['term']->name,
				'files' => (object) $existing,
			);
		}

		$site  = ( $this->site )();
		$tiles = $site->browser_tiles();

		return array(
			'restUrl'    => rest_url( UploadController::NAMESPACE . UploadController::ROUTE ),
			'filesUrl'   => rest_url( UploadController::NAMESPACE . FilesController::ROUTE ),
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
			'locale'     => Format::language_tag( get_user_locale() ),
			'strings'    => Strings::for_admin(),
		);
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
					<legend>
					<?php
					/* translators: 1: smallest tolerance, 2: largest tolerance, in metres. */
					echo esc_html( vsprintf( __( 'Point reduction tolerances (%1$s–%2$s m)', 'sprocketry-routes' ), FieldRules::tolerance_limits() ) );
					?>
					</legend>
					<label for="spr-routes-lateral"><?php esc_html_e( 'Sideways (m)', 'sprocketry-routes' ); ?></label>
					<input type="number" id="spr-routes-lateral" min="<?php echo esc_attr( (string) FieldRules::TOLERANCE_MIN ); ?>" max="<?php echo esc_attr( (string) FieldRules::TOLERANCE_MAX ); ?>" step="0.01" aria-describedby="spr-routes-tolerance-problem">
					<label for="spr-routes-elevation"><?php esc_html_e( 'Elevation (m)', 'sprocketry-routes' ); ?></label>
					<input type="number" id="spr-routes-elevation" min="<?php echo esc_attr( (string) FieldRules::TOLERANCE_MIN ); ?>" max="<?php echo esc_attr( (string) FieldRules::TOLERANCE_MAX ); ?>" step="0.01" aria-describedby="spr-routes-tolerance-problem">
					<span id="spr-routes-tolerance-problem" class="spr-routes-admin__field-problem spr-routes-admin__tolerance-problem"></span>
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
	 * Prints what the last file action did, after the page reloads.
	 *
	 * @param string $message Success message, or an empty string.
	 */
	private static function render_result( string $message ): void {
		if ( '' === $message ) {
			return;
		}

		printf(
			'<div class="notice notice-success" role="status"><p>%1$s</p><p>%2$s</p></div>',
			esc_html( $message ),
			esc_html__( 'If your site uses a page-caching plugin, clear its cache so posts link to the file\'s new address.', 'sprocketry-routes' )
		);
	}

	/**
	 * Warns about a rename or move that never finished, with the posts to
	 * check (security review SR-04). Posts the user can't edit are counted
	 * but not named (SR-15).
	 *
	 * @param array{from: string, to: string, posts: list<array{id: int, title: string}>, started: int}|null $record The record, or null.
	 */
	private static function render_unfinished( ?array $record ): void {
		if ( null === $record ) {
			return;
		}

		printf(
			'<div class="notice notice-warning spr-routes-unfinished" role="alert"><p>%s</p>',
			esc_html(
				sprintf(
					/* translators: 1: old file and category, e.g. "ride.gpx" in Taiwan, 2: new file and category, 3: date and time. */
					__( 'A rename or move did not finish: %1$s was to become %2$s (started %3$s). Check where the file is now, and that these posts show it:', 'sprocketry-routes' ),
					$record['from'],
					$record['to'],
					wp_date( self::text_option( 'date_format' ) . ' ' . self::text_option( 'time_format' ), $record['started'] )
				)
			)
		);
		echo '<ul>';

		foreach ( $record['posts'] as $post ) {
			// Another editor may see this notice: name only posts this user can edit, as in "Used by" (SR-15).
			if ( ! current_user_can( 'edit_post', $post['id'] ) ) {
				printf( '<li>%s</li>', esc_html( FileUsage::hidden_title() ) );
				continue;
			}

			$link = get_edit_post_link( $post['id'], 'raw' );

			if ( is_string( $link ) && '' !== $link ) {
				printf( '<li><a href="%1$s">%2$s</a></li>', esc_url( $link ), esc_html( $post['title'] ) );
			} else {
				printf( '<li>%s</li>', esc_html( $post['title'] ) );
			}
		}

		echo '</ul><p>' . esc_html__( 'This notice disappears seven days after the action started.', 'sprocketry-routes' ) . '</p></div>';
	}

	/**
	 * A text option, or an empty string.
	 *
	 * @param string $name Option name.
	 * @return string
	 */
	private static function text_option( string $name ): string {
		$value = get_option( $name );

		return is_string( $value ) ? $value : '';
	}
}
