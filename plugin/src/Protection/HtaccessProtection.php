<?php
/**
 * Protects the GPX folder with an .htaccess block.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Protection;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Writes the plugin's marked block into uploads/gpx/.htaccess (upload release
 * design note, part B). WordPress's insert_with_markers() replaces only the
 * text between "# BEGIN Sprocketry Routes" and "# END Sprocketry Routes", so
 * any other rules in the file are kept.
 *
 * The rules use only directives that WordPress's own pretty permalinks
 * already rely on being allowed in .htaccess (mod_rewrite, mod_mime and
 * mod_headers, all "FileInfo"), each inside <IfModule>, so they cannot break
 * a site whose permalinks work. Access control (Require) and Options are
 * avoided because many hosts forbid them in .htaccess and would then fail
 * every request for the folder, which would break the maps.
 */
final class HtaccessProtection {

	/**
	 * Marker name used for the block.
	 */
	public const MARKER = 'Sprocketry Routes';

	/**
	 * Creates the protection.
	 *
	 * @param string $folder Absolute path of uploads/gpx, without a trailing slash.
	 */
	public function __construct(
		private readonly string $folder
	) {}

	/**
	 * Creates the protection for this WordPress site.
	 *
	 * @return self
	 */
	public static function for_site(): self {
		$uploads = wp_upload_dir( null, false );

		return new self( rtrim( $uploads['basedir'], '/\\' ) . '/gpx' );
	}

	/**
	 * The rules in the block.
	 *
	 * - Every request that is not for a .gpx file is refused (403). That covers
	 *   scripts, other uploaded files and the folder listing itself.
	 * - .gpx files are sent as GPX, always downloaded, never sniffed as HTML.
	 *
	 * @return list<string> Lines of the block.
	 */
	public static function rules(): array {
		return array(
			'# Only .gpx files may be fetched from this folder; everything else, including listings, is refused.',
			'<IfModule mod_rewrite.c>',
			'RewriteEngine On',
			'RewriteRule !\.gpx$ - [F,NC]',
			'</IfModule>',
			'<IfModule mod_mime.c>',
			'AddType application/gpx+xml .gpx',
			'</IfModule>',
			'<IfModule mod_headers.c>',
			'<FilesMatch "\.(?i:gpx)$">',
			'Header set Content-Disposition "attachment"',
			'Header set X-Content-Type-Options "nosniff"',
			'</FilesMatch>',
			'</IfModule>',
		);
	}

	/**
	 * Creates the folder if needed and writes or updates the block.
	 *
	 * @return bool Whether the block is in place.
	 */
	public function ensure(): bool {
		if ( ! wp_mkdir_p( $this->folder ) ) {
			return false;
		}

		if ( ! function_exists( 'insert_with_markers' ) ) {
			require_once ABSPATH . 'wp-admin/includes/misc.php';
		}

		return insert_with_markers( $this->folder . '/.htaccess', self::MARKER, self::rules() );
	}
}
