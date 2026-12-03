<?php
/**
 * Which posts show each GPX file.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

use Sprocketry\Routes\Admin\PostSource;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Finds the posts that show each file, for the GPX Files page's "Used by"
 * column and for the rename, move and delete forms (file management design
 * note, criteria 1 and 6). Each shortcode is checked by the same inspector
 * the map renders from, so a post counts exactly when its map shows the
 * file. List-mode posts count for every file in their category.
 */
final class FileUsage {

	/**
	 * Creates the finder.
	 *
	 * @param \Closure(): list<array{id: int, title: string, status: string, content: string}> $posts     Loads the posts that may contain the shortcode.
	 * @param MapInspector                                                                     $inspector Decides what each shortcode shows.
	 */
	public function __construct(
		private readonly \Closure $posts,
		private readonly MapInspector $inspector
	) {}

	/**
	 * A finder over the site's posts and pages.
	 *
	 * @param MapInspector $inspector Decides what each shortcode shows.
	 * @return self
	 */
	public static function for_site( MapInspector $inspector ): self {
		return new self( static fn (): array => PostSource::posts(), $inspector );
	}

	/**
	 * The posts that show each file.
	 *
	 * A post appears once per file. A post with both a map of the file and a
	 * list of its category counts as a map, because renaming the file
	 * changes that post.
	 *
	 * @return array<string, list<array{id: int, title: string, status: string, list: bool}>> Posts by file URL, in the order they were loaded.
	 */
	public function by_file(): array {
		$usage = array();

		foreach ( ( $this->posts )() as $post ) {
			foreach ( ShortcodeParser::find( $post['content'] ) as $shortcode ) {
				$inspection = $this->inspector->inspect( $shortcode['attributes'] );
				$shown      = null === $inspection->file ? array() : array( $inspection->file->url => false );

				if ( Inspection::KIND_LIST === $inspection->kind ) {
					foreach ( $inspection->files as $file ) {
						$shown[ $file->url ] = true;
					}
				}

				foreach ( $shown as $url => $list ) {
					$known = $usage[ $url ][ $post['id'] ]['list'] ?? true;

					$usage[ $url ][ $post['id'] ] = array(
						'id'     => $post['id'],
						'title'  => $post['title'],
						'status' => $post['status'],
						'list'   => $list && $known,
					);
				}
			}
		}

		return array_map( 'array_values', $usage );
	}
}
