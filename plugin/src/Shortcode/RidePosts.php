<?php
/**
 * Finds the post that shows each ride of a Trip overview map.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Gpx\Library;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Links each ride to its post (trip overview design note, Q1 and Q1a).
 *
 * A ride's post is the oldest published, public post with a single-map
 * `[gpx-view]` shortcode that shows its file. Only posts any visitor can
 * read are considered, so a trip overview never reveals a draft, a scheduled,
 * private or password-protected post, or even its title. The lookup runs on
 * every render, like the settings, so a post is linked as soon as it is
 * published; it reads no request parameters.
 */
final class RidePosts {

	/**
	 * Creates the finder.
	 *
	 * @param \Closure(): list<array{id: int, title: string, url: string, content: string}> $posts   Loads the published, public posts that mention the shortcode, oldest first.
	 * @param \Closure(): Library                                                           $library Creates the GPX library.
	 */
	public function __construct(
		private readonly \Closure $posts,
		private readonly \Closure $library
	) {}

	/**
	 * Creates the finder for this site.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		return new self( static fn (): array => self::public_posts(), static fn (): Library => Library::for_site() );
	}

	/**
	 * Every published, public post that shows each file as a single map,
	 * oldest first, by file address; worked out once per finder (SR-12).
	 *
	 * @var array<string, list<array{id: int, url: string, title: string}>>|null
	 */
	private ?array $index = null;

	/**
	 * Finds each file's post: the oldest published, public post that shows
	 * it as a single map, other than the given post.
	 *
	 * One finder serves every overview on a page, so the posts are searched
	 * once per request, however many overviews it shows (security review
	 * SR-12).
	 *
	 * @param list<GpxFile> $files   The rides.
	 * @param int           $exclude Id of the overview's own post, never linked.
	 * @return array<string, array{url: string, title: string}> By file address; files with no post are left out.
	 */
	public function for_files( array $files, int $exclude ): array {
		if ( array() === $files ) {
			return array();
		}

		$index = $this->index();
		$links = array();

		foreach ( $files as $file ) {
			foreach ( $index[ $file->url ] ?? array() as $post ) {
				if ( $post['id'] !== $exclude ) {
					$links[ $file->url ] = array(
						'url'   => $post['url'],
						'title' => $post['title'],
					);
					break;
				}
			}
		}

		return $links;
	}

	/**
	 * Builds the index of posts by file, once. Each category and file name
	 * is looked up in the library once. The single-map rule is MapInspector's
	 * (both attributes set, then Library::find), applied directly so no
	 * settings are resolved per shortcode; see MapInspector's class comment.
	 *
	 * @return array<string, list<array{id: int, url: string, title: string}>>
	 */
	private function index(): array {
		if ( null !== $this->index ) {
			return $this->index;
		}

		$library = ( $this->library )();
		$found   = array();
		$index   = array();

		foreach ( ( $this->posts )() as $post ) {
			foreach ( ShortcodeParser::find( $post['content'] ) as $shortcode ) {
				$attributes = MapInspector::normalise_attributes( $shortcode['attributes'] );
				$category   = trim( $attributes['category'] ?? '' );
				$file_name  = trim( $attributes['gpx-file'] ?? '' );

				// Only single maps show a ride; other overviews don't count.
				if ( '' === $category || '' === $file_name ) {
					continue;
				}

				$key = $category . "\0" . $file_name;

				if ( ! array_key_exists( $key, $found ) ) {
					$found[ $key ] = $library->find( $category, $file_name );
				}

				$file = $found[ $key ];

				if ( ! $file instanceof GpxFile ) {
					continue;
				}

				// Posts come oldest first; a post showing a file twice counts once.
				$shown = $index[ $file->url ] ?? array();
				$last  = array_key_last( $shown );

				if ( null === $last || $shown[ $last ]['id'] !== $post['id'] ) {
					$index[ $file->url ][] = array(
						'id'    => $post['id'],
						'url'   => $post['url'],
						'title' => $post['title'],
					);
				}
			}
		}

		$this->index = $index;
		return $index;
	}

	/**
	 * Loads the published posts any visitor can read that mention the
	 * shortcode, oldest first.
	 *
	 * Uses WordPress's post search, so no database query is written by hand.
	 * Separate from PostSource::posts(), which serves editors and takes
	 * drafts and private posts too; this one must only ever see public posts
	 * (security review SR-51).
	 *
	 * @return list<array{id: int, title: string, url: string, content: string}>
	 */
	public static function public_posts(): array {
		$found = get_posts(
			array(
				'post_type'              => 'any',
				'post_status'            => 'publish',
				'has_password'           => false,
				'posts_per_page'         => -1,
				's'                      => 'gpx-view',
				// Only content, title and address are used (SR-12).
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
				'orderby'                => array(
					'date' => 'ASC',
					'ID'   => 'ASC',
				),
			)
		);
		$posts = array();

		foreach ( $found as $post ) {
			if ( ! is_post_publicly_viewable( $post ) ) {
				continue;
			}

			$posts[] = array(
				'id'      => $post->ID,
				'title'   => get_the_title( $post ),
				'url'     => get_permalink( $post ),
				'content' => $post->post_content,
			);
		}

		return $posts;
	}
}
