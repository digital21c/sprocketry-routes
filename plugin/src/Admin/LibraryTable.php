<?php
/**
 * The GPX Files page's library: files, the posts that use them, the
 * rename, move and delete forms, and the deleted files.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Files\FileManager;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Rendering\Format;
use Sprocketry\Routes\Upload\NameRules;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Prints the library (file management design note, section 2).
 *
 * Each file row has a "Used by" list and Rename, Move and Delete buttons.
 * Each button opens its form in a row below the file (decision Q5); the
 * browser module (assets/js/admin/file-actions.js) opens and closes the
 * forms and sends the actions. Every value is escaped where it is printed.
 */
final class LibraryTable {

	/**
	 * Creates the table.
	 *
	 * @param Library $library The library, for point counts.
	 */
	public function __construct(
		private readonly Library $library
	) {}

	/**
	 * Prints the library section.
	 *
	 * @param list<array{term: \WP_Term, files: list<GpxFile>}>                                               $categories Categories and their files.
	 * @param array<string, list<array{id: int, title: string, status: string, list: bool, type: string}>>    $usage      Posts that show each file, by URL.
	 * @param list<array{slug: string, category: string, id: string, name: string, deleted: int, bytes: int}> $deleted    Deleted files.
	 */
	public function render( array $categories, array $usage, array $deleted ): void {
		echo '<section class="spr-routes-admin__section" aria-labelledby="spr-routes-library-heading">';
		printf( '<h2 id="spr-routes-library-heading">%s</h2>', esc_html__( 'Library', 'sprocketry-routes' ) );

		$shown = false;
		$row   = 0;
		$terms = array_map( static fn ( array $category ): \WP_Term => $category['term'], $categories );

		foreach ( $categories as $category ) {
			if ( array() === $category['files'] ) {
				continue;
			}

			$shown = true;
			$term  = $category['term'];

			$heading_id = 'spr-routes-category-' . $term->slug;

			printf( '<h3 id="%1$s">%2$s</h3>', esc_attr( $heading_id ), esc_html( $term->name ) );
			// The category's Trip overview map (trip overview design note, Q6).
			printf(
				'<p><button type="button" class="button spr-routes-admin__copy" data-shortcode="%1$s" aria-describedby="%2$s">%3$s</button></p>',
				esc_attr( NameRules::overview_shortcode( $term->name, $term->slug ) ),
				esc_attr( $heading_id ),
				esc_html__( 'Copy overview shortcode', 'sprocketry-routes' )
			);
			echo '<table class="widefat spr-routes-admin__library"><thead><tr>';

			foreach ( array( __( 'File', 'sprocketry-routes' ), __( 'Size', 'sprocketry-routes' ), __( 'Modified', 'sprocketry-routes' ), __( 'Points', 'sprocketry-routes' ), __( 'Used by', 'sprocketry-routes' ), __( 'Actions', 'sprocketry-routes' ) ) as $heading ) {
				printf( '<th scope="col">%s</th>', esc_html( $heading ) );
			}

			echo '</tr></thead><tbody>';

			foreach ( $category['files'] as $file ) {
				++$row;
				$others = array_values( array_filter( $terms, static fn ( \WP_Term $other ): bool => $other->slug !== $term->slug ) );
				$this->file_rows( $row, $term, $file, $usage[ $file->url ] ?? array(), $others );
			}

			echo '</tbody></table>';
		}

		if ( ! $shown ) {
			printf( '<p>%s</p>', esc_html__( 'There are no GPX files yet.', 'sprocketry-routes' ) );
		}

		echo '</section>';
		self::render_deleted( $deleted );
	}

	/**
	 * Prints one file's row and the row holding its forms.
	 *
	 * @param int                                                                           $row    Row number, for unique ids.
	 * @param \WP_Term                                                                      $term   The file's category.
	 * @param GpxFile                                                                       $file   The file.
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $posts  Posts that show it.
	 * @param list<\WP_Term>                                                                $others The other categories.
	 */
	private function file_rows( int $row, \WP_Term $term, GpxFile $file, array $posts, array $others ): void {
		$file_id = 'spr-routes-file-' . $row;
		$form_id = 'spr-routes-form-' . $row;
		$data    = sprintf(
			' data-category="%1$s" data-file="%2$s" data-stamp="%3$s"',
			esc_attr( $term->slug ),
			esc_attr( $file->file_name ),
			esc_attr( FileManager::stamp( $file ) )
		);

		printf(
			'<tr class="spr-routes-admin__file"%1$s><td><a href="%2$s" download="%3$s" id="%4$s">%5$s</a></td><td>%6$s</td><td>%7$s</td><td>%8$s</td><td>',
			$data, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values above.
			esc_url( $file->url ),
			esc_attr( $file->file_name ),
			esc_attr( $file_id ),
			esc_html( $file->file_name ),
			esc_html( Format::size( $file->bytes ) ),
			esc_html( Format::date_time( $file->modified ) ),
			esc_html( number_format_i18n( $this->library->point_count( $term->slug, $file->file_name ) ) )
		);
		self::used_by( $posts );

		// Buttons are described by the file's name, so they can be told apart
		// while each name stays its visible text (code review CR-35).
		printf(
			'</td><td class="spr-routes-admin__actions"><button type="button" class="button spr-routes-admin__copy" data-shortcode="%1$s" aria-describedby="%2$s">%3$s</button>',
			esc_attr( NameRules::minimal_shortcode( $term->name, $term->slug, $file->file_name ) ),
			esc_attr( $file_id ),
			esc_html__( 'Copy shortcode', 'sprocketry-routes' )
		);

		foreach ( array(
			'rename' => __( 'Rename', 'sprocketry-routes' ),
			'move'   => __( 'Move', 'sprocketry-routes' ),
			'delete' => __( 'Delete', 'sprocketry-routes' ),
		) as $panel => $label ) {
			printf(
				' <button type="button" class="button spr-routes-admin__open" data-panel="%1$s" aria-expanded="false" aria-controls="%2$s" aria-describedby="%3$s">%4$s</button>',
				esc_attr( $panel ),
				esc_attr( $form_id ),
				esc_attr( $file_id ),
				esc_html( $label )
			);
		}

		printf( '</td></tr><tr class="spr-routes-admin__form-row" id="%1$s"%2$s hidden><td colspan="6">', esc_attr( $form_id ), $data ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values above.

		$maps  = array_values( array_filter( $posts, static fn ( array $post ): bool => ! $post['list'] ) );
		$lists = array_values( array_filter( $posts, static fn ( array $post ): bool => $post['list'] ) );

		self::rename_panel( $row, $file, $maps );
		self::move_panel( $row, $file, $maps, $lists, $others );
		self::delete_panel( $file, $maps, $lists );

		echo '</td></tr>';
	}

	/**
	 * Prints the "Used by" cell's content: "Not used", or a disclosure listing the posts.
	 *
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $posts Posts that show the file.
	 */
	private static function used_by( array $posts ): void {
		if ( array() === $posts ) {
			echo esc_html__( 'Not used', 'sprocketry-routes' );
			return;
		}

		printf(
			'<details class="spr-routes-admin__used-by"><summary>%s</summary>',
			esc_html( self::count_by_type( $posts ) )
		);
		self::post_list( $posts );
		echo '</details>';
	}

	/**
	 * Counts posts by type, such as "1 post and 1 page" (1.0.0). Patterns and
	 * other types with an editor screen are rare, so they share one count.
	 *
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $posts Posts that show the file.
	 * @return string The counts, joined as a list.
	 */
	private static function count_by_type( array $posts ): string {
		$types  = array_count_values( array_column( $posts, 'type' ) );
		$posts  = $types['post'] ?? 0;
		$pages  = $types['page'] ?? 0;
		$others = array_sum( $types ) - $posts - $pages;
		$parts  = array();

		if ( $posts > 0 ) {
			/* translators: %d: number of posts. */
			$parts[] = sprintf( _n( '%d post', '%d posts', $posts, 'sprocketry-routes' ), $posts );
		}

		if ( $pages > 0 ) {
			/* translators: %d: number of pages. */
			$parts[] = sprintf( _n( '%d page', '%d pages', $pages, 'sprocketry-routes' ), $pages );
		}

		if ( $others > 0 ) {
			/* translators: %d: number of other items, such as synced patterns. */
			$parts[] = sprintf( _n( '%d other item', '%d other items', $others, 'sprocketry-routes' ), $others );
		}

		$last = (string) array_pop( $parts );

		return array() === $parts
			? $last
			: sprintf(
				/* translators: 1: counts such as "2 posts, 1 page", 2: the last count, such as "1 other item". */
				__( '%1$s and %2$s', 'sprocketry-routes' ),
				implode( _x( ', ', 'list separator', 'sprocketry-routes' ), $parts ),
				$last
			);
	}

	/**
	 * Prints posts as a list of links to edit them, with their status.
	 *
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $posts Posts.
	 */
	private static function post_list( array $posts ): void {
		echo '<ul class="spr-routes-admin__posts">';

		foreach ( $posts as $post ) {
			// A post the user can't edit: no link, title or status (SR-15).
			if ( '' === $post['status'] ) {
				printf( '<li>%s</li>', esc_html( $post['title'] ) );
				continue;
			}

			$parts = array( ShortcodeCheckPage::status_label( $post['status'] ) );

			if ( $post['list'] ) {
				$parts[] = __( 'trip overview', 'sprocketry-routes' );
			}

			$link = sprintf(
				'<a href="%1$s">%2$s</a>',
				esc_url( (string) get_edit_post_link( $post['id'], 'raw' ) ),
				esc_html( '' === $post['title'] ? __( '(no title)', 'sprocketry-routes' ) : $post['title'] )
			);

			printf(
				'<li>%s</li>',
				sprintf(
					/* translators: 1: link to a post, 2: its status, such as "Published, trip overview". */
					esc_html__( '%1$s (%2$s)', 'sprocketry-routes' ),
					$link, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_url() and esc_html() just above.
					esc_html( implode( wp_get_list_item_separator(), $parts ) )
				)
			);
		}

		echo '</ul>';
	}

	/**
	 * Prints the rename form.
	 *
	 * @param int                                                                           $row  Row number.
	 * @param GpxFile                                                                       $file The file.
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $maps Posts whose maps show it.
	 */
	private static function rename_panel( int $row, GpxFile $file, array $maps ): void {
		$field = 'spr-routes-rename-' . $row;

		echo '<div class="spr-routes-admin__panel" data-panel="rename" hidden>';
		printf(
			'<p><label for="%1$s">%2$s</label><br><input type="text" id="%1$s" class="regular-text spr-routes-admin__field" value="%3$s" maxlength="%4$s" spellcheck="false" aria-describedby="%1$s-hint"></p>',
			esc_attr( $field ),
			esc_html(
				sprintf(
					/* translators: %s: file name. */
					__( 'New name for %s', 'sprocketry-routes' ),
					$file->file_name
				)
			),
			esc_attr( $file->file_name ),
			esc_attr( (string) NameRules::MAX_FILE_NAME_LENGTH )
		);
		printf( '<p class="description" id="%1$s-hint">%2$s</p>', esc_attr( $field ), esc_html__( 'The name, without .gpx, is also the title readers see on the map.', 'sprocketry-routes' ) );
		self::updated_posts( $maps );
		self::buttons( 'rename', __( 'Rename', 'sprocketry-routes' ) );
		echo '</div>';
	}

	/**
	 * Prints the move form.
	 *
	 * @param int                                                                           $row    Row number.
	 * @param GpxFile                                                                       $file   The file.
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $maps   Posts whose maps show it.
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $lists  Trip overview posts that show it.
	 * @param list<\WP_Term>                                                                $others The other categories.
	 */
	private static function move_panel( int $row, GpxFile $file, array $maps, array $lists, array $others ): void {
		echo '<div class="spr-routes-admin__panel" data-panel="move" hidden>';

		if ( array() === $others ) {
			printf( '<p>%s</p>', esc_html__( 'There is no other category to move it to.', 'sprocketry-routes' ) );
			self::buttons( '', '' );
			echo '</div>';
			return;
		}

		$field = 'spr-routes-move-' . $row;

		printf(
			'<p><label for="%1$s">%2$s</label><br><select id="%1$s" class="spr-routes-admin__field">',
			esc_attr( $field ),
			esc_html(
				sprintf(
					/* translators: %s: file name. */
					__( 'Move %s to', 'sprocketry-routes' ),
					$file->file_name
				)
			)
		);

		foreach ( $others as $other ) {
			printf( '<option value="%1$s">%2$s</option>', esc_attr( $other->slug ), esc_html( $other->name ) );
		}

		echo '</select></p>';
		self::updated_posts( $maps );

		if ( array() !== $lists ) {
			printf( '<p>%s</p>', esc_html__( 'These posts show this category\'s trip overview, which will no longer include it:', 'sprocketry-routes' ) );
			self::post_list( $lists );
		}

		self::buttons( 'move', __( 'Move', 'sprocketry-routes' ) );
		echo '</div>';
	}

	/**
	 * Prints the delete form: refused while maps show the file (decision Q3).
	 *
	 * @param GpxFile                                                                       $file  The file.
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $maps  Posts whose maps show it.
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $lists Trip overview posts that show it.
	 */
	private static function delete_panel( GpxFile $file, array $maps, array $lists ): void {
		echo '<div class="spr-routes-admin__panel" data-panel="delete" hidden>';

		if ( array() !== $maps ) {
			printf( '<p>%s</p>', esc_html( FileManager::in_use_message() ) );
			self::post_list( $maps );
			self::buttons( '', '' );
			echo '</div>';
			return;
		}

		printf(
			'<p>%s</p>',
			esc_html(
				sprintf(
					/* translators: %s: file name. */
					__( 'Delete %s? You can restore it under "Deleted files" until you delete it permanently.', 'sprocketry-routes' ),
					$file->file_name
				)
			)
		);

		if ( array() !== $lists ) {
			printf( '<p>%s</p>', esc_html__( 'These posts show this category\'s trip overview, which will no longer include it:', 'sprocketry-routes' ) );
			self::post_list( $lists );
		}

		self::buttons( 'delete', __( 'Delete', 'sprocketry-routes' ) );
		echo '</div>';
	}

	/**
	 * Prints which posts a rename or move will update.
	 *
	 * @param list<array{id: int, title: string, status: string, list: bool, type: string}> $maps Posts whose maps show the file.
	 */
	private static function updated_posts( array $maps ): void {
		if ( array() === $maps ) {
			printf( '<p>%s</p>', esc_html__( 'No post shows this file in a map.', 'sprocketry-routes' ) );
			return;
		}

		printf( '<p>%s</p>', esc_html__( 'These posts show this file and will be updated to match. WordPress keeps a revision of each, and their "last modified" date changes:', 'sprocketry-routes' ) );
		self::post_list( $maps );
	}

	/**
	 * Prints a form's buttons and its message area.
	 *
	 * @param string $action Action the confirm button sends, or "" for no confirm button.
	 * @param string $label  The confirm button's label.
	 */
	private static function buttons( string $action, string $label ): void {
		echo '<p>';

		if ( '' !== $action ) {
			printf( '<button type="button" class="button button-primary spr-routes-admin__confirm" data-action="%1$s">%2$s</button> ', esc_attr( $action ), esc_html( $label ) );
		}

		printf( '<button type="button" class="button spr-routes-admin__cancel">%s</button></p>', esc_html__( 'Cancel', 'sprocketry-routes' ) );
		echo '<div class="spr-routes-admin__panel-message" role="alert"></div>';
	}

	/**
	 * Prints the deleted files (decision Q2).
	 *
	 * @param list<array{slug: string, category: string, id: string, name: string, deleted: int, bytes: int}> $deleted Deleted files, newest first.
	 */
	private static function render_deleted( array $deleted ): void {
		echo '<section class="spr-routes-admin__section" aria-labelledby="spr-routes-deleted-heading">';
		printf( '<h2 id="spr-routes-deleted-heading">%s</h2>', esc_html__( 'Deleted files', 'sprocketry-routes' ) );

		if ( array() === $deleted ) {
			printf( '<p>%s</p></section>', esc_html__( 'No deleted files.', 'sprocketry-routes' ) );
			return;
		}

		printf(
			'<p>%1$s</p><table class="widefat spr-routes-admin__deleted"><thead><tr><th scope="col">%2$s</th><th scope="col">%3$s</th><th scope="col">%4$s</th><th scope="col">%5$s</th><th scope="col">%6$s</th></tr></thead><tbody>',
			esc_html__( 'Deleted files can\'t be downloaded or shown on maps. Restore one to use it again.', 'sprocketry-routes' ),
			esc_html__( 'File', 'sprocketry-routes' ),
			esc_html__( 'Category', 'sprocketry-routes' ),
			esc_html__( 'Deleted', 'sprocketry-routes' ),
			esc_html__( 'Size', 'sprocketry-routes' ),
			esc_html__( 'Actions', 'sprocketry-routes' )
		);

		foreach ( $deleted as $index => $item ) {
			$name_id = 'spr-routes-deleted-' . $index;
			$form_id = 'spr-routes-purge-' . $index;
			$data    = sprintf( ' data-category="%1$s" data-id="%2$s"', esc_attr( $item['slug'] ), esc_attr( $item['id'] ) );

			printf(
				'<tr class="spr-routes-admin__deleted-file"%1$s><td id="%2$s">%3$s</td><td>%4$s</td><td>%5$s</td><td>%6$s</td><td class="spr-routes-admin__actions"><button type="button" class="button spr-routes-admin__confirm" data-action="restore" aria-describedby="%2$s">%7$s</button> <button type="button" class="button spr-routes-admin__open" data-panel="purge" aria-expanded="false" aria-controls="%8$s" aria-describedby="%2$s">%9$s</button><div class="spr-routes-admin__panel-message" role="alert"></div></td></tr>',
				$data, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values above.
				esc_attr( $name_id ),
				esc_html( $item['name'] ),
				esc_html( $item['category'] ),
				esc_html( Format::date_time( $item['deleted'] ) ),
				esc_html( Format::size( $item['bytes'] ) ),
				esc_html__( 'Restore', 'sprocketry-routes' ),
				esc_attr( $form_id ),
				esc_html__( 'Delete permanently', 'sprocketry-routes' )
			);
			printf( '<tr class="spr-routes-admin__form-row" id="%1$s"%2$s hidden><td colspan="5"><div class="spr-routes-admin__panel" data-panel="purge" hidden>', esc_attr( $form_id ), $data ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr() values above.
			printf(
				'<p>%s</p>',
				esc_html(
					sprintf(
						/* translators: %s: file name. */
						__( 'Delete %s permanently? This can\'t be undone.', 'sprocketry-routes' ),
						$item['name']
					)
				)
			);
			self::buttons( 'purge', __( 'Delete permanently', 'sprocketry-routes' ) );
			echo '</div></td></tr>';
		}

		echo '</tbody></table></section>';
	}
}
