<?php
/**
 * Rules for file names and track names on upload.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The authoritative name rules (the browser's lib/names.js mirrors them for
 * earlier feedback). Messages are plain text for editors, escaped on output.
 */
final class NameRules {

	/**
	 * Longest file name, including ".gpx".
	 */
	public const MAX_FILE_NAME_LENGTH = 200;

	/**
	 * Longest file name in bytes: the limit of the usual Linux filesystems,
	 * which a long name in a non-Latin script reaches before 200 characters
	 * (code review CR-20).
	 */
	public const MAX_FILE_NAME_BYTES = 255;

	/**
	 * Longest track name.
	 */
	public const MAX_TRACK_NAME_LENGTH = 200;

	/**
	 * Starts with a letter or digit, then letters, digits, spaces and ._()- only, ending ".gpx".
	 */
	private const FILE_NAME_PATTERN = '/^[\p{L}\p{N}][\p{L}\p{N} ._()\-]*\.gpx$/iuD';

	/**
	 * A WordPress category slug, which names the category's folder (it may
	 * contain percent-encoded UTF-8). The one definition for uploads and for
	 * reading the library (code review CR-08).
	 */
	public const SLUG_PATTERN = '/^[a-z0-9%_-]{1,200}$/D';

	/**
	 * Name parts some web servers would run as scripts, e.g. "ride.php.gpx".
	 */
	private const SCRIPT_PART_PATTERN = '/\.(php\d*|phtml|phar|pht|cgi|pl|py|rb|sh|asp|aspx|jsp|shtml|htaccess)\./i';

	/**
	 * Whether a name is a plain file name the library can serve: valid UTF-8,
	 * within the length limits, and in the allowed form. The same rule as
	 * uploads apart from the script-extension check, which only refuses new
	 * names (code review CR-08).
	 *
	 * @param string $name File name, including ".gpx".
	 * @return bool
	 */
	public static function is_plain_file_name( string $name ): bool {
		return 1 === preg_match( '//u', $name )
			&& mb_strlen( $name ) <= self::MAX_FILE_NAME_LENGTH
			&& strlen( $name ) <= self::MAX_FILE_NAME_BYTES
			&& 1 === preg_match( self::FILE_NAME_PATTERN, $name );
	}

	/**
	 * Explains why a file name is not allowed.
	 *
	 * @param string $name File name, including ".gpx".
	 * @return string|null Message for editors, or null if the name is allowed.
	 */
	public static function file_name_problem( string $name ): ?string {
		if ( '' === $name ) {
			return __( 'Enter a file name.', 'sprocketry-routes' );
		}

		if ( 1 !== preg_match( '//u', $name ) || mb_strlen( $name ) > self::MAX_FILE_NAME_LENGTH ) {
			return sprintf(
				/* translators: %d: maximum number of characters. */
				__( 'The file name must be at most %d characters.', 'sprocketry-routes' ),
				self::MAX_FILE_NAME_LENGTH
			);
		}

		if ( strlen( $name ) > self::MAX_FILE_NAME_BYTES ) {
			return __( 'The file name is too long for the server; shorten it.', 'sprocketry-routes' );
		}

		if ( 1 !== preg_match( self::FILE_NAME_PATTERN, $name ) ) {
			return __( 'The file name must start with a letter or digit, use only letters, digits, spaces and . _ ( ) -, and end in .gpx.', 'sprocketry-routes' );
		}

		if ( 1 === preg_match( self::SCRIPT_PART_PATTERN, $name ) ) {
			return __( 'The file name must not contain a script extension such as .php before .gpx.', 'sprocketry-routes' );
		}

		return null;
	}

	/**
	 * Explains why a track name is not allowed (an empty name is allowed).
	 *
	 * @param string $name Track name.
	 * @return string|null Message for editors, or null if the name is allowed.
	 */
	public static function track_name_problem( string $name ): ?string {
		if ( 1 !== preg_match( '//u', $name ) || mb_strlen( $name ) > self::MAX_TRACK_NAME_LENGTH ) {
			return sprintf(
				/* translators: %d: maximum number of characters. */
				__( 'The track name must be at most %d characters of text.', 'sprocketry-routes' ),
				self::MAX_TRACK_NAME_LENGTH
			);
		}

		if ( 1 === preg_match( '/[\x00-\x1F\x7F]/', $name ) ) {
			return __( 'The track name must not contain control characters such as tabs or line breaks.', 'sprocketry-routes' );
		}

		return null;
	}

	/**
	 * The minimal shortcode for a saved file: category and gpx-file only.
	 *
	 * @param string $category_name Category name (the slug is used if the name contains quotes or brackets).
	 * @param string $category_slug Category slug.
	 * @param string $file_name     File name.
	 * @return string Shortcode text.
	 */
	public static function minimal_shortcode( string $category_name, string $category_slug, string $file_name ): string {
		return sprintf( '[gpx-view category="%s" gpx-file="%s"]', self::category_value( $category_name, $category_slug ), $file_name );
	}

	/**
	 * The minimal shortcode for a category's Trip overview map: category only
	 * (trip overview design note, Q6).
	 *
	 * @param string $category_name Category name (the slug is used if the name contains quotes or brackets).
	 * @param string $category_slug Category slug.
	 * @return string Shortcode text.
	 */
	public static function overview_shortcode( string $category_name, string $category_slug ): string {
		return sprintf( '[gpx-view category="%s"]', self::category_value( $category_name, $category_slug ) );
	}

	/**
	 * The category as a shortcode writes it: its name, or its slug when the
	 * name would not lead back to this category. That is when the name
	 * contains characters that would end the attribute or the shortcode, or
	 * a backslash, which WordPress reads as an escape; or when WordPress's
	 * lookup by name finds another category, as it can when categories under
	 * different parents share a name (security review SR-06). Every place
	 * that writes a category value uses this one rule.
	 *
	 * @param string $category_name Category name.
	 * @param string $category_slug Category slug.
	 * @return string The value.
	 */
	public static function category_value( string $category_name, string $category_slug ): string {
		if ( 1 === preg_match( '/["\[\]\\\\]/', $category_name ) ) {
			return $category_slug;
		}

		$term = get_term_by( 'name', $category_name, 'category' );

		return $term instanceof \WP_Term && $term->slug === $category_slug ? $category_name : $category_slug;
	}

	/**
	 * A category by slug, for requests that name one by its slug (uploads,
	 * moves and the other file actions; security review SR-51).
	 *
	 * @param string $slug Category slug.
	 * @return \WP_Term|null The category, or null if the slug is malformed or there is none.
	 */
	public static function category( string $slug ): ?\WP_Term {
		$term = 1 === preg_match( self::SLUG_PATTERN, $slug ) ? get_term_by( 'slug', $slug, 'category' ) : false;

		return $term instanceof \WP_Term ? $term : null;
	}
}
