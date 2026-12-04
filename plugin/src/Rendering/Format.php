<?php
/**
 * File sizes and dates as the admin pages show them.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rendering;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * One place for the size, date and language formats the maps, the GPX Files
 * page, the shortcode check page and the upload endpoint share (code review
 * CR-29).
 */
final class Format {

	/**
	 * A file size, e.g. "12.3 KB".
	 *
	 * @param int $bytes Size in bytes.
	 * @return string The size.
	 */
	public static function size( int $bytes ): string {
		return (string) size_format( $bytes, 1 );
	}

	/**
	 * A time in the site's date and time formats.
	 *
	 * @param int $timestamp Unix timestamp.
	 * @return string Date and time.
	 */
	public static function date_time( int $timestamp ): string {
		$date = get_option( 'date_format' );
		$time = get_option( 'time_format' );

		return (string) wp_date( ( is_string( $date ) ? $date : 'Y-m-d' ) . ' ' . ( is_string( $time ) ? $time : 'H:i' ), $timestamp );
	}

	/**
	 * A WordPress locale as a BCP 47 language tag for the browser's number
	 * and date formats. Shared by the maps and the admin pages (code review
	 * CR-29); the browser checks again that it can use the tag (CR-07).
	 *
	 * @param string $wp_locale WordPress locale, e.g. "en_AU".
	 * @return string E.g. "en-AU"; "en" if the locale is unusual.
	 */
	public static function language_tag( string $wp_locale ): string {
		$tag = str_replace( '_', '-', $wp_locale );

		return 1 === preg_match( '/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/D', $tag ) ? $tag : 'en';
	}
}
