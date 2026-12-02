<?php
/**
 * The GPX Files → Shortcode check page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Assets;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Rendering\Strings;
use Sprocketry\Routes\Shortcode\Inspection;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Lists every problem with every map on the site (shortcode check design
 * note). The server reports shortcode and file problems; the browser module
 * (assets/js/admin/check-page.js) then checks each file's contents with the
 * same checks the maps use, adds those problems and re-sorts the list.
 *
 * Read-only: the page has no forms and reads no request parameters.
 */
final class ShortcodeCheckPage {

	/**
	 * Admin page slug.
	 */
	public const SLUG = 'sprocketry-routes-check';

	/**
	 * Capability needed (approved 2026-11-30).
	 */
	public const CAPABILITY = 'edit_others_posts';

	/**
	 * Flags that make JSON safe inside a <script type="application/json"> block.
	 */
	private const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

	/**
	 * Hook suffix WordPress assigned to the page, used to load assets only there.
	 *
	 * @var string
	 */
	private string $hook_suffix = '';

	/**
	 * Creates the page.
	 *
	 * @param \Closure(): ShortcodeCheck $check   Creates the check for the current user.
	 * @param \Closure(): Library        $library Creates the GPX library.
	 * @param Assets                     $assets  Script and style registry.
	 */
	public function __construct(
		private readonly \Closure $check,
		private readonly \Closure $library,
		private readonly Assets $assets
	) {}

	/**
	 * Adds the item under GPX Files. Hooked to admin_menu, after the GPX Files page.
	 */
	public function add_menu(): void {
		$suffix = add_submenu_page(
			GpxFilesPage::SLUG,
			__( 'Shortcode check', 'sprocketry-routes' ),
			__( 'Shortcode check', 'sprocketry-routes' ),
			self::CAPABILITY,
			self::SLUG,
			array( $this, 'render' )
		);

		$this->hook_suffix = is_string( $suffix ) ? $suffix : '';
	}

	/**
	 * Loads the page's script and style on this page only. Hooked to admin_enqueue_scripts.
	 *
	 * @param string $hook_suffix Current admin page.
	 */
	public function enqueue( string $hook_suffix ): void {
		if ( '' !== $this->hook_suffix && $hook_suffix === $this->hook_suffix ) {
			$this->assets->enqueue_check();
		}
	}

	/**
	 * Prints the page.
	 */
	public function render(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to check shortcodes.', 'sprocketry-routes' ), 403 );
		}

		$report  = ( $this->check )()->run();
		$strings = Strings::for_check_page();

		echo '<div class="wrap spr-routes-admin spr-routes-check">';
		printf( '<h1>%s</h1>', esc_html__( 'Shortcode check', 'sprocketry-routes' ) );
		printf( '<p>%s</p>', esc_html__( 'Every [gpx-view] map in published, scheduled, draft, pending and private posts and pages, checked exactly as when the post is shown. Fix problems in the post editor.', 'sprocketry-routes' ) );
		printf( '<p class="spr-routes-check__summary" role="status">%s</p>', esc_html( self::summary( $report['posts'], $report['maps'], $strings ) ) );

		if ( $report['truncated'] ) {
			printf(
				'<div class="notice notice-warning inline"><p>%s</p></div>',
				esc_html(
					sprintf(
						/* translators: %d: maximum number of maps listed. */
						__( 'Only the first %d maps are listed.', 'sprocketry-routes' ),
						ShortcodeCheck::MAX_MAPS
					)
				)
			);
		}

		if ( array() === $report['posts'] ) {
			printf( '<p>%s</p>', esc_html__( 'No post uses [gpx-view].', 'sprocketry-routes' ) );
		} else {
			$this->render_maps( $report['posts'], $strings );
		}

		$this->render_unused( $report['posts'] );
		printf(
			'<p><a class="button" href="%1$s">%2$s</a></p>',
			esc_url( admin_url( 'admin.php?page=' . self::SLUG ) ),
			esc_html__( 'Check again', 'sprocketry-routes' )
		);
		printf(
			'<script type="application/json" class="spr-routes-check__config">%s</script>',
			wp_json_encode(
				array(
					'locale'  => str_replace( '_', '-', get_user_locale() ),
					'strings' => $strings,
				),
				self::JSON_FLAGS
			)
		);
		echo '</div>';
	}

	/**
	 * The summary line for the problems found on the server.
	 *
	 * @param list<array{maps: list<array{inspection: Inspection, text: string, rank: int}>}> $posts   Checked posts.
	 * @param int                                                                             $maps    Number of maps.
	 * @param array<string, string>                                                           $strings Text.
	 * @return string
	 */
	private static function summary( array $posts, int $maps, array $strings ): string {
		$counts = array(
			'errors'   => 0,
			'warnings' => 0,
			'data'     => 0,
			'notes'    => 0,
		);

		foreach ( $posts as $post ) {
			foreach ( $post['maps'] as $map ) {
				$counts['errors']   += count( $map['inspection']->errors );
				$counts['warnings'] += count( $map['inspection']->warnings );
				$counts['notes']    += count( $map['inspection']->notes );
			}
		}

		$text  = Strings::fill(
			$strings['summaryTotals'] ?? '',
			array(
				'posts' => count( $posts ),
				'maps'  => $maps,
			)
		);
		$text .= ' ' . ( 0 === $counts['errors'] + $counts['warnings']
			? $strings['summaryNone'] ?? ''
			: Strings::fill( $strings['summaryCounts'] ?? '', $counts ) );

		return $counts['notes'] > 0 ? $text . ' ' . Strings::fill( $strings['summaryNotes'] ?? '', $counts ) : $text;
	}

	/**
	 * Prints the table of maps, one group per post.
	 *
	 * @param list<array{id: int, title: string, status: string, rank: int, maps: list<array{text: string, inspection: Inspection, rank: int}>}> $posts   Checked posts, worst first.
	 * @param array<string, string>                                                                                                              $strings Text.
	 */
	private function render_maps( array $posts, array $strings ): void {
		printf(
			'<p class="spr-routes-check__toggle" hidden><input type="checkbox" id="spr-routes-check-all"> <label for="spr-routes-check-all">%s</label></p>',
			esc_html__( 'Show maps without problems too', 'sprocketry-routes' )
		);
		printf( '<p class="spr-routes-check__files" role="status">%s</p>', esc_html( $strings['filesUnchecked'] ?? '' ) );
		printf(
			'<table class="widefat spr-routes-check__table"><caption class="screen-reader-text">%1$s</caption><thead><tr><th scope="col">%2$s</th><th scope="col">%3$s</th><th scope="col">%4$s</th></tr></thead>',
			esc_html__( 'Maps and their problems, grouped by post, worst first', 'sprocketry-routes' ),
			esc_html__( 'Post', 'sprocketry-routes' ),
			esc_html__( 'Shortcode', 'sprocketry-routes' ),
			esc_html__( 'Problems', 'sprocketry-routes' )
		);

		foreach ( $posts as $post ) {
			printf( '<tbody class="spr-routes-check__post" data-rank="%s">', esc_attr( (string) $post['rank'] ) );

			foreach ( $post['maps'] as $map ) {
				$this->render_map( $post, $map, $strings );
			}

			echo '</tbody>';
		}

		echo '</table>';
	}

	/**
	 * Prints one map's row.
	 *
	 * @param array{id: int, title: string, status: string}          $post    The post.
	 * @param array{text: string, inspection: Inspection, rank: int} $map     The map.
	 * @param array<string, string>                                  $strings Text.
	 */
	private function render_map( array $post, array $map, array $strings ): void {
		$inspection = $map['inspection'];
		$problems   = array();

		foreach ( array(
			'error'   => $inspection->errors,
			'warning' => $inspection->warnings,
			'note'    => $inspection->notes,
		) as $severity => $messages ) {
			foreach ( $messages as $message ) {
				$problems[] = array( $severity, $message );
			}
		}

		$edit  = get_edit_post_link( $post['id'], 'raw' );
		$view  = get_permalink( $post['id'] );
		$title = '' === $post['title'] ? __( '(no title)', 'sprocketry-routes' ) : $post['title'];
		$text  = mb_strlen( $map['text'] ) > 200 ? mb_substr( $map['text'], 0, 199 ) . '…' : $map['text'];

		printf(
			'<tr class="spr-routes-check__map" data-rank="%1$s"%2$s%3$s><th scope="row"><a href="%4$s">%5$s</a> <span class="spr-routes-check__status">%6$s</span><br><a href="%7$s">%8$s</a></th><td><code>%9$s</code></td><td><ul class="spr-routes-check__problems">',
			esc_attr( (string) $map['rank'] ),
			null === $inspection->file ? '' : ' data-file="' . esc_url( $inspection->file->url ) . '"',
			array() === $problems ? ' hidden' : '',
			esc_url( (string) $edit ),
			esc_html( $title ),
			esc_html( self::status_label( $post['status'] ) ),
			esc_url( is_string( $view ) ? $view : '' ),
			esc_html__( 'View', 'sprocketry-routes' ),
			esc_html( $text )
		);

		if ( array() === $problems ) {
			printf( '<li class="spr-routes-check__none">%s</li>', esc_html( $strings['noProblems'] ?? '' ) );
		}

		foreach ( $problems as [ $severity, $message ] ) {
			printf(
				'<li class="spr-routes-check__problem spr-routes-check__problem--%1$s" data-severity="%1$s"><strong>%2$s:</strong> %3$s</li>',
				esc_attr( $severity ),
				esc_html( $strings[ 'severity' . ucfirst( $severity ) ] ?? $severity ),
				esc_html( $message )
			);
		}

		echo '</ul></td></tr>';
	}

	/**
	 * Prints the files no checked post uses.
	 *
	 * @param list<array{maps: list<array{inspection: Inspection, text: string, rank: int}>}> $posts Checked posts.
	 */
	private function render_unused( array $posts ): void {
		$library = ( $this->library )();
		$files   = array();

		foreach ( get_categories( array( 'hide_empty' => false ) ) as $term ) {
			$files[] = array(
				'name'  => $term->name,
				'files' => $library->files_in( $term->slug ),
			);
		}

		$unused = ShortcodeCheck::unused_files( $files, $posts );

		echo '<section class="spr-routes-admin__section" aria-labelledby="spr-routes-unused-heading">';
		printf( '<h2 id="spr-routes-unused-heading">%s</h2>', esc_html__( 'Unused GPX files', 'sprocketry-routes' ) );

		if ( array() === $unused ) {
			printf( '<p>%s</p></section>', esc_html__( 'Every GPX file in the library is used by at least one checked post.', 'sprocketry-routes' ) );
			return;
		}

		printf(
			'<p>%1$s</p><table class="widefat striped spr-routes-check__unused"><thead><tr><th scope="col">%2$s</th><th scope="col">%3$s</th><th scope="col">%4$s</th><th scope="col">%5$s</th></tr></thead><tbody>',
			esc_html__( 'For information only: these files are not used by any checked post. Nothing is deleted.', 'sprocketry-routes' ),
			esc_html__( 'File', 'sprocketry-routes' ),
			esc_html__( 'Category', 'sprocketry-routes' ),
			esc_html__( 'Size', 'sprocketry-routes' ),
			esc_html__( 'Modified', 'sprocketry-routes' )
		);

		foreach ( $unused as $item ) {
			printf(
				'<tr><td><a href="%1$s" download="%2$s">%3$s</a></td><td>%4$s</td><td>%5$s</td><td>%6$s</td></tr>',
				esc_url( $item['file']->url ),
				esc_attr( $item['file']->file_name ),
				esc_html( $item['file']->file_name ),
				esc_html( $item['category'] ),
				esc_html( (string) size_format( $item['file']->bytes, 1 ) ),
				esc_html( self::date( $item['file'] ) )
			);
		}

		echo '</tbody></table></section>';
	}

	/**
	 * A post status in words.
	 *
	 * @param string $status Status key.
	 * @return string
	 */
	private static function status_label( string $status ): string {
		return match ( $status ) {
			'publish' => __( 'Published', 'sprocketry-routes' ),
			'future'  => __( 'Scheduled', 'sprocketry-routes' ),
			'draft'   => __( 'Draft', 'sprocketry-routes' ),
			'pending' => __( 'Pending', 'sprocketry-routes' ),
			default   => __( 'Private', 'sprocketry-routes' ),
		};
	}

	/**
	 * A file's modification time in the site's date and time format.
	 *
	 * @param GpxFile $file File.
	 * @return string
	 */
	private static function date( GpxFile $file ): string {
		$date = get_option( 'date_format' );
		$time = get_option( 'time_format' );

		return (string) wp_date( ( is_string( $date ) ? $date : 'Y-m-d' ) . ' ' . ( is_string( $time ) ? $time : 'H:i' ), $file->modified );
	}
}
