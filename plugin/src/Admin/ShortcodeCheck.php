<?php
/**
 * Checks every [gpx-view] shortcode on the site.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Shortcode\Inspection;
use Sprocketry\Routes\Shortcode\MapInspector;
use Sprocketry\Routes\Shortcode\ShortcodeParser;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Collects every map in the posts the current user may edit, each checked by
 * the same inspector the shortcode renders from, and the library files no
 * checked post uses (shortcode check design note, section 2).
 *
 * Read-only: nothing is written anywhere.
 */
final class ShortcodeCheck {

	/**
	 * Most maps listed on one page (design note, "Many posts").
	 */
	public const MAX_MAPS = 1000;

	/**
	 * Severity ranks, worst first.
	 */
	public const RANKS = array(
		'error'   => 4,
		'warning' => 3,
		'data'    => 2,
		'note'    => 1,
	);

	/**
	 * Creates a check.
	 *
	 * @param \Closure(): list<array{id: int, title: string, status: string, content: string}> $posts    Loads the posts to check.
	 * @param \Closure(int): bool                                                              $can_edit Whether the current user may edit a post.
	 * @param MapInspector                                                                     $inspector Checks each shortcode.
	 */
	public function __construct(
		private readonly \Closure $posts,
		private readonly \Closure $can_edit,
		private readonly MapInspector $inspector
	) {}

	/**
	 * Checks every map.
	 *
	 * Posts come back grouped, worst first; within a severity, in the order
	 * they were loaded (newest first).
	 *
	 * @return array{posts: list<array{id: int, title: string, status: string, rank: int, maps: list<array{text: string, inspection: Inspection, rank: int}>}>, maps: int, truncated: bool}
	 */
	public function run(): array {
		$posts     = array();
		$count     = 0;
		$truncated = false;

		foreach ( ( $this->posts )() as $post ) {
			if ( ! ( $this->can_edit )( $post['id'] ) ) {
				continue;
			}

			$maps = array();

			foreach ( ShortcodeParser::find( $post['content'] ) as $shortcode ) {
				if ( $count >= self::MAX_MAPS ) {
					$truncated = true;
					break;
				}

				$inspection = $this->inspector->inspect( $shortcode['attributes'] );
				$maps[]     = array(
					'text'       => $shortcode['text'],
					'inspection' => $inspection,
					'rank'       => self::rank( $inspection ),
				);
				++$count;
			}

			if ( array() !== $maps ) {
				$posts[] = array(
					'id'     => $post['id'],
					'title'  => $post['title'],
					'status' => $post['status'],
					'rank'   => max( array_column( $maps, 'rank' ) ),
					'maps'   => $maps,
				);
			}

			// The maps checked so far, including this post's, stay listed.
			if ( $truncated ) {
				break;
			}
		}

		// usort is stable, so equal ranks keep the loading order.
		usort( $posts, static fn ( array $a, array $b ): int => $b['rank'] <=> $a['rank'] );

		return array(
			'posts'     => $posts,
			'maps'      => $count,
			'truncated' => $truncated,
		);
	}

	/**
	 * The worst severity of one map's problems found on the server.
	 *
	 * Data problems are found later, in the browser.
	 *
	 * @param Inspection $inspection Inspection.
	 * @return int Rank from RANKS, or 0 when there is nothing to report.
	 */
	public static function rank( Inspection $inspection ): int {
		return match ( true ) {
			array() !== $inspection->errors   => self::RANKS['error'],
			array() !== $inspection->warnings => self::RANKS['warning'],
			array() !== $inspection->notes    => self::RANKS['note'],
			default                           => 0,
		};
	}

	/**
	 * Library files that no checked map uses or list-mode post lists.
	 *
	 * Files are matched by their address, which names both the category
	 * folder and the file.
	 *
	 * @param list<array{name: string, files: list<GpxFile>}>                                 $library Each category's name and files.
	 * @param list<array{maps: list<array{inspection: Inspection, text: string, rank: int}>}> $posts   Checked posts, from run().
	 * @return list<array{category: string, file: GpxFile}>
	 */
	public static function unused_files( array $library, array $posts ): array {
		$used = array();

		foreach ( $posts as $post ) {
			foreach ( $post['maps'] as $map ) {
				// A list-mode post links every file it lists (code review CR-06).
				$files = $map['inspection']->files;

				if ( null !== $map['inspection']->file ) {
					$files[] = $map['inspection']->file;
				}

				foreach ( $files as $file ) {
					$used[ $file->url ] = true;
				}
			}
		}

		$unused = array();

		foreach ( $library as $category ) {
			foreach ( $category['files'] as $file ) {
				if ( ! isset( $used[ $file->url ] ) ) {
					$unused[] = array(
						'category' => $category['name'],
						'file'     => $file,
					);
				}
			}
		}

		return $unused;
	}
}
