<?php
/**
 * Renames, moves, deletes and restores GPX files in the library.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

use Sprocketry\Routes\Admin\PostSource;
use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Upload\NameRules;
use Sprocketry\Routes\Upload\SaveOutcome;
use Sprocketry\Routes\Upload\TrackStore;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The file management actions (file management design note, section 2).
 *
 * Every action checks all its input first, so a refusal changes nothing:
 * the category and file must exist, the file must be exactly as the page
 * showed it (its size and time, the "stamp"), and names follow the upload
 * rules. Files are never overwritten: they move into place with the same
 * no-overwrite step as uploads (TrackStore::publish).
 *
 * Renaming or moving a file updates the posts that show it, all or
 * nothing (decision Q1). Deleted files are kept, not downloadable, in a
 * hidden ".deleted" folder inside their category's folder (decision Q2):
 * each as a random name ending ".gpx-deleted", which the folder's
 * .htaccess refuses to serve, with a small JSON record of its name and
 * deletion time.
 */
final class FileManager {

	/**
	 * Folder inside each category's folder that holds deleted files.
	 */
	public const DELETED_FOLDER = '.deleted';

	/**
	 * Ending of a deleted file's data.
	 */
	private const DELETED_DATA = '.gpx-deleted';

	/**
	 * A deleted file's id: random hexadecimal.
	 */
	private const ID_PATTERN = '/^[0-9a-f]{16}$/';

	/**
	 * Creates the manager.
	 *
	 * @param string                                                                           $base_dir  Absolute path of uploads/gpx, without a trailing slash.
	 * @param Library                                                                          $library   The library over the same folder.
	 * @param MapInspector                                                                     $inspector Decides what each shortcode shows.
	 * @param FileUsage                                                                        $usage     Finds the posts that show each file.
	 * @param PostUpdater                                                                      $updater   Saves changed posts, all or nothing.
	 * @param \Closure(): list<array{id: int, title: string, status: string, content: string}> $posts     Loads the posts that may show a file.
	 * @param \Closure(int): bool                                                              $can_edit  Whether the current user may edit a post.
	 */
	public function __construct(
		private readonly string $base_dir,
		private readonly Library $library,
		private readonly MapInspector $inspector,
		private readonly FileUsage $usage,
		private readonly PostUpdater $updater,
		private readonly \Closure $posts,
		private readonly \Closure $can_edit
	) {}

	/**
	 * The manager for this WordPress site.
	 *
	 * @param MapInspector $inspector Decides what each shortcode shows.
	 * @return self
	 */
	public static function for_site( MapInspector $inspector ): self {
		return new self(
			Library::site_folder(),
			Library::for_site(),
			$inspector,
			FileUsage::for_site( $inspector ),
			PostUpdater::for_site(),
			static fn (): array => PostSource::posts(),
			static fn ( int $id ): bool => current_user_can( 'edit_post', $id )
		);
	}

	/**
	 * A file's stamp: its size and modification time, as the page shows it.
	 * An action whose stamp no longer matches is refused (criterion 12).
	 *
	 * @param GpxFile $file File, as listed by Library::files_in().
	 * @return string E.g. "4096-1764750000".
	 */
	public static function stamp( GpxFile $file ): string {
		return $file->bytes . '-' . $file->modified;
	}

	/**
	 * Renames a file and updates the posts that show it.
	 *
	 * @param string $slug     Category slug.
	 * @param string $name     Current file name.
	 * @param string $stamp    The file's stamp as the page showed it.
	 * @param string $new_name New file name.
	 * @return FileOutcome
	 */
	public function rename( string $slug, string $name, string $stamp, string $new_name ): FileOutcome {
		$source = $this->locate( $slug, $name, $stamp );

		if ( $source instanceof FileOutcome ) {
			return $source;
		}

		$problem = NameRules::file_name_problem( $new_name )
			?? ( $new_name === $name ? __( 'The new name is the same as the old one.', 'sprocketry-routes' ) : null );

		if ( null !== $problem ) {
			return FileOutcome::refused( $problem );
		}

		return $this->relocate(
			$source,
			$slug,
			$new_name,
			'gpx-file',
			$new_name,
			static fn ( int $posts ): string => sprintf(
				/* translators: 1: old file name, 2: new file name, 3: number of posts updated. */
				_n( 'Renamed "%1$s" to "%2$s"; %3$d post was updated.', 'Renamed "%1$s" to "%2$s"; %3$d posts were updated.', $posts, 'sprocketry-routes' ),
				$name,
				$new_name,
				$posts
			)
		);
	}

	/**
	 * Moves a file to another category and updates the posts that show it.
	 *
	 * Each updated shortcode keeps the form it used for the category: a slug
	 * stays a slug, and a name becomes the new category's name (or its slug,
	 * if the name contains characters a shortcode can't hold).
	 *
	 * @param string $slug   Category slug.
	 * @param string $name   File name.
	 * @param string $stamp  The file's stamp as the page showed it.
	 * @param string $target Slug of the category to move it to.
	 * @return FileOutcome
	 */
	public function move( string $slug, string $name, string $stamp, string $target ): FileOutcome {
		$source = $this->locate( $slug, $name, $stamp );

		if ( $source instanceof FileOutcome ) {
			return $source;
		}

		$term = self::category( $target );

		if ( null === $term || $term->slug === $slug ) {
			return FileOutcome::refused( __( 'Choose another existing category.', 'sprocketry-routes' ) );
		}

		$written_as = 1 === preg_match( '/["\[\]]/', $term->name ) ? $term->slug : $term->name;

		return $this->relocate(
			$source,
			$term->slug,
			$name,
			'category',
			static fn ( array $attributes ): string => trim( $attributes['category'] ?? '' ) === $slug ? $term->slug : $written_as,
			static fn ( int $posts ): string => sprintf(
				/* translators: 1: file name, 2: category name, 3: number of posts updated. */
				_n( 'Moved "%1$s" to %2$s; %3$d post was updated.', 'Moved "%1$s" to %2$s; %3$d posts were updated.', $posts, 'sprocketry-routes' ),
				$name,
				$term->name,
				$posts
			)
		);
	}

	/**
	 * Deletes a file no map shows, keeping it to be restored (decisions Q2, Q3).
	 *
	 * @param string $slug  Category slug.
	 * @param string $name  File name.
	 * @param string $stamp The file's stamp as the page showed it.
	 * @return FileOutcome
	 */
	public function delete( string $slug, string $name, string $stamp ): FileOutcome {
		$source = $this->locate( $slug, $name, $stamp );

		if ( $source instanceof FileOutcome ) {
			return $source;
		}

		$maps = array_values(
			array_filter(
				$this->usage->by_file()[ $source['file']->url ] ?? array(),
				static fn ( array $post ): bool => ! $post['list']
			)
		);

		if ( array() !== $maps ) {
			return FileOutcome::refused(
				__( 'Posts show this file, so it can\'t be deleted. Remove it from these posts first:', 'sprocketry-routes' ),
				self::summaries( $maps )
			);
		}

		$folder = $this->deleted_folder( $slug );
		$id     = bin2hex( random_bytes( 8 ) );
		$record = wp_json_encode(
			array(
				'name'    => $name,
				'deleted' => time(),
			)
		);

		if ( null === $folder || ! is_string( $record ) || strlen( $record ) !== file_put_contents( $folder . '/' . $id . '.json', $record ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Inside the library folder; see TrackStore.
			return FileOutcome::failed( self::not_changed() );
		}

		// A fresh random name, so this rename can't replace anything.
		if ( ! rename( $source['path'], $folder . '/' . $id . self::DELETED_DATA ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename -- Same filesystem, confined to the library.
			wp_delete_file( $folder . '/' . $id . '.json' );
			return FileOutcome::failed( self::not_changed() );
		}

		return FileOutcome::done(
			sprintf(
				/* translators: %s: file name. */
				__( 'Deleted "%s". It can be restored under "Deleted files".', 'sprocketry-routes' ),
				$name
			)
		);
	}

	/**
	 * The deleted files, newest first.
	 *
	 * @return list<array{slug: string, category: string, id: string, name: string, deleted: int, bytes: int}>
	 *
	 * @phpstan-impure The answer depends on the filesystem, which can change between calls.
	 */
	public function deleted(): array {
		$found = array();

		foreach ( get_categories( array( 'hide_empty' => false ) ) as $term ) {
			$folder = $this->existing_deleted_folder( $term->slug );

			if ( null === $folder ) {
				continue;
			}

			foreach ( (array) glob( $folder . '/*.json' ) as $path ) {
				$id     = is_string( $path ) ? basename( $path, '.json' ) : '';
				$record = $this->record( $term->slug, $id );

				if ( null !== $record ) {
					$found[] = array(
						'slug'     => $term->slug,
						'category' => $term->name,
						'id'       => $id,
						'name'     => $record['name'],
						'deleted'  => $record['deleted'],
						'bytes'    => (int) filesize( $record['data'] ),
					);
				}
			}
		}

		usort( $found, static fn ( array $a, array $b ): int => $b['deleted'] <=> $a['deleted'] );

		return $found;
	}

	/**
	 * Puts a deleted file back in its category, unchanged.
	 *
	 * @param string $slug Category slug.
	 * @param string $id   The deleted file's id.
	 * @return FileOutcome
	 */
	public function restore( string $slug, string $id ): FileOutcome {
		$record = null === self::category( $slug ) ? null : $this->record( $slug, $id );
		$folder = null === $record ? null : $this->category_folder( $slug, false );

		if ( null === $record || null === $folder ) {
			return FileOutcome::refused( self::changed() );
		}

		$restored = TrackStore::publish( $record['data'], $folder . '/' . $record['name'], false );

		if ( SaveOutcome::EXISTS === $restored ) {
			return FileOutcome::refused(
				sprintf(
					/* translators: %s: file name. */
					__( 'A file called "%s" is already in this category. Rename it first.', 'sprocketry-routes' ),
					$record['name']
				)
			);
		}

		if ( SaveOutcome::SAVED !== $restored ) {
			return FileOutcome::failed( self::not_changed() );
		}

		wp_delete_file( $record['json'] );

		return FileOutcome::done(
			sprintf(
				/* translators: %s: file name. */
				__( 'Restored "%s".', 'sprocketry-routes' ),
				$record['name']
			)
		);
	}

	/**
	 * Removes a deleted file for good.
	 *
	 * @param string $slug Category slug.
	 * @param string $id   The deleted file's id.
	 * @return FileOutcome
	 */
	public function purge( string $slug, string $id ): FileOutcome {
		$record = $this->record( $slug, $id );

		if ( null === $record ) {
			return FileOutcome::refused( self::changed() );
		}

		wp_delete_file( $record['data'] );
		wp_delete_file( $record['json'] );

		return FileOutcome::done(
			sprintf(
				/* translators: %s: file name. */
				__( 'Deleted "%s" permanently.', 'sprocketry-routes' ),
				$record['name']
			)
		);
	}

	/**
	 * Moves a file to a new name or folder and updates the posts showing it.
	 *
	 * Order: the posts to change are worked out while the file is still in
	 * place (the inspector finds files on disk); the file moves; then the
	 * posts are saved. If any post fails, the file moves back.
	 *
	 * @param array{path: string, file: GpxFile}             $source    The file.
	 * @param string                                         $slug      Target category slug.
	 * @param string                                         $name      Target file name.
	 * @param string                                         $attribute Shortcode attribute to change.
	 * @param string|\Closure(array<string, string>): string $value The new attribute value, or a function giving it.
	 * @param \Closure(int): string                          $message   The success message for a number of updated posts.
	 * @return FileOutcome
	 */
	private function relocate( array $source, string $slug, string $name, string $attribute, string|\Closure $value, \Closure $message ): FileOutcome {
		$folder = $this->category_folder( $slug, true );

		if ( null === $folder ) {
			return FileOutcome::failed( self::not_changed() );
		}

		$target = $folder . '/' . $name;

		if ( TrackStore::name_taken( $target ) ) {
			return self::exists( $name );
		}

		$url     = $source['file']->url;
		$shows   = fn ( array $attributes ): bool => $this->inspector->inspect( $attributes )->file?->url === $url;
		$changes = array();
		$locked  = array();
		$titles  = array();

		foreach ( ( $this->posts )() as $post ) {
			$rewritten = ShortcodeRewriter::rewrite( $post['content'], $shows, $attribute, $value );

			if ( 0 === $rewritten['count'] ) {
				continue;
			}

			$titles[ $post['id'] ] = $post['title'];
			$changes[]             = array(
				'id'     => $post['id'],
				'before' => $post['content'],
				'after'  => $rewritten['content'],
			);

			if ( ! ( $this->can_edit )( $post['id'] ) ) {
				$locked[] = $post;
			}
		}

		if ( array() !== $locked ) {
			return FileOutcome::refused( __( 'You can\'t edit some posts that show this file, so nothing was changed:', 'sprocketry-routes' ), self::summaries( $locked ) );
		}

		$moved = TrackStore::publish( $source['path'], $target, false );

		if ( SaveOutcome::SAVED !== $moved ) {
			return SaveOutcome::EXISTS === $moved ? self::exists( $name ) : FileOutcome::failed( self::not_changed() );
		}

		$failed = $this->updater->apply( $changes );

		if ( null !== $failed ) {
			TrackStore::publish( $target, $source['path'], false );

			return FileOutcome::failed(
				sprintf(
					/* translators: %s: post title. */
					__( 'The post "%s" could not be updated, so nothing was changed. It may have been edited meanwhile; try again.', 'sprocketry-routes' ),
					$titles[ $failed ] ?? ''
				)
			);
		}

		return FileOutcome::done( $message( count( $changes ) ) );
	}

	/**
	 * Finds a file the page showed, and checks it has not changed since.
	 *
	 * @param string $slug  Category slug.
	 * @param string $name  File name.
	 * @param string $stamp The file's stamp as the page showed it.
	 * @return array{path: string, file: GpxFile}|FileOutcome The file, or why it can't be used.
	 */
	private function locate( string $slug, string $name, string $stamp ): array|FileOutcome {
		if ( null === self::category( $slug ) || ! NameRules::is_plain_file_name( $name ) ) {
			return FileOutcome::refused( self::changed() );
		}

		foreach ( $this->library->files_in( $slug ) as $file ) {
			if ( $file->file_name === $name ) {
				$path = realpath( $this->base_dir . '/' . $slug . '/' . $name );

				return false !== $path && self::stamp( $file ) === $stamp
					? array(
						'path' => $path,
						'file' => $file,
					)
					: FileOutcome::refused( self::changed() );
			}
		}

		return FileOutcome::refused( self::changed() );
	}

	/**
	 * A category's folder, confined to the library.
	 *
	 * @param string $slug   Category slug (checked here).
	 * @param bool   $create Whether to create the folder if it is missing.
	 * @return string|null Absolute path, or null if it can't be used.
	 */
	private function category_folder( string $slug, bool $create ): ?string {
		if ( 1 !== preg_match( NameRules::SLUG_PATTERN, $slug ) ) {
			return null;
		}

		$folder = $this->base_dir . '/' . $slug;

		if ( $create && ! is_dir( $folder ) ) {
			wp_mkdir_p( $folder );
		}

		return self::confined( $folder, $this->base_dir );
	}

	/**
	 * A category's deleted-files folder, created if needed.
	 *
	 * @param string $slug Category slug.
	 * @return string|null Absolute path, or null if it can't be used.
	 */
	private function deleted_folder( string $slug ): ?string {
		$category = $this->category_folder( $slug, false );

		if ( null === $category ) {
			return null;
		}

		if ( ! is_dir( $category . '/' . self::DELETED_FOLDER ) ) {
			wp_mkdir_p( $category . '/' . self::DELETED_FOLDER );
		}

		return $this->existing_deleted_folder( $slug );
	}

	/**
	 * A category's deleted-files folder, if it exists.
	 *
	 * @param string $slug Category slug.
	 * @return string|null Absolute path, or null.
	 */
	private function existing_deleted_folder( string $slug ): ?string {
		$category = $this->category_folder( $slug, false );

		return null === $category ? null : self::confined( $category . '/' . self::DELETED_FOLDER, $this->base_dir );
	}

	/**
	 * Reads and checks a deleted file's record.
	 *
	 * @param string $slug Category slug.
	 * @param string $id   The deleted file's id.
	 * @return array{name: string, deleted: int, data: string, json: string}|null The record and its two paths, or null if anything is missing or damaged.
	 */
	private function record( string $slug, string $id ): ?array {
		$folder = 1 === preg_match( self::ID_PATTERN, $id ) ? $this->existing_deleted_folder( $slug ) : null;

		if ( null === $folder || ! is_file( $folder . '/' . $id . '.json' ) || ! is_file( $folder . '/' . $id . self::DELETED_DATA ) ) {
			return null;
		}

		$record  = json_decode( (string) file_get_contents( $folder . '/' . $id . '.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Our own small record inside the library.
		$name    = is_array( $record ) ? ( $record['name'] ?? null ) : null;
		$deleted = is_array( $record ) ? ( $record['deleted'] ?? null ) : null;

		return is_string( $name ) && NameRules::is_plain_file_name( $name ) && is_int( $deleted )
			? array(
				'name'    => $name,
				'deleted' => $deleted,
				'data'    => $folder . '/' . $id . self::DELETED_DATA,
				'json'    => $folder . '/' . $id . '.json',
			)
			: null;
	}

	/**
	 * A path resolved and checked to lie inside the library.
	 *
	 * @param string $path Path.
	 * @param string $base The library folder.
	 * @return string|null The resolved path, or null if it is missing or outside.
	 */
	private static function confined( string $path, string $base ): ?string {
		$real = realpath( $path );
		$root = realpath( $base );

		return false !== $real && false !== $root && str_starts_with( $real, $root . DIRECTORY_SEPARATOR ) ? $real : null;
	}

	/**
	 * A category by slug.
	 *
	 * @param string $slug Category slug.
	 * @return \WP_Term|null The category, or null if there is none.
	 */
	private static function category( string $slug ): ?\WP_Term {
		$term = 1 === preg_match( NameRules::SLUG_PATTERN, $slug ) ? get_term_by( 'slug', $slug, 'category' ) : false;

		return $term instanceof \WP_Term ? $term : null;
	}

	/**
	 * Post ids and titles for a message.
	 *
	 * @param list<array{id: int, title: string}> $posts Posts.
	 * @return list<array{id: int, title: string}>
	 */
	private static function summaries( array $posts ): array {
		return array_map(
			static fn ( array $post ): array => array(
				'id'    => $post['id'],
				'title' => $post['title'],
			),
			$posts
		);
	}

	/**
	 * The refusal for a name already taken.
	 *
	 * @param string $name File name.
	 * @return FileOutcome
	 */
	private static function exists( string $name ): FileOutcome {
		return FileOutcome::refused(
			sprintf(
				/* translators: %s: file name. */
				__( 'A file called "%s" is already there. Choose another name.', 'sprocketry-routes' ),
				$name
			)
		);
	}

	/**
	 * The message for a file that changed since the page opened (criterion 12).
	 *
	 * @return string
	 */
	private static function changed(): string {
		return __( 'This file has changed since the page was opened. Reload the page.', 'sprocketry-routes' );
	}

	/**
	 * The message for a failure that left everything as it was.
	 *
	 * @return string
	 */
	private static function not_changed(): string {
		return __( 'The file could not be changed. Nothing was changed; please try again.', 'sprocketry-routes' );
	}
}
