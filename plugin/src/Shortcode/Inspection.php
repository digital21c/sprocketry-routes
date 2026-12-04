<?php
/**
 * What one [gpx-view] shortcode shows, and what is wrong with it.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Shortcode;

use Sprocketry\Routes\Gpx\GpxFile;
use Sprocketry\Routes\Settings\Resolved;
use Sprocketry\Routes\Settings\SiteSettings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The outcome of checking one shortcode. The shortcode renders from it and
 * the shortcode check page reports from it, so both always agree
 * (shortcode check design note, section 2).
 */
final class Inspection {

	/**
	 * `[gpx-view]` with no attributes: GPX Viewer's old track editor.
	 */
	public const KIND_BARE = 'bare';

	/**
	 * `[gpx-view category="…"]`: the Trip overview map (formerly list mode).
	 */
	public const KIND_LIST = 'list';

	/**
	 * A map that readers can see.
	 */
	public const KIND_MAP = 'map';

	/**
	 * A map that readers see as "unavailable".
	 */
	public const KIND_UNAVAILABLE = 'unavailable';

	/**
	 * Creates an inspection.
	 *
	 * @param string            $kind     One of the KIND_* constants.
	 * @param list<string>      $errors   Problems that stop the map or list from showing.
	 * @param list<string>      $warnings Values that fell back to another layer.
	 * @param list<string>      $notes    Information for editors; nothing is broken.
	 * @param GpxFile|null      $file     The file, for a map.
	 * @param Resolved|null     $settings Effective settings, for a map or a trip overview.
	 * @param SiteSettings|null $site     Site-wide settings used, for a map or a trip overview.
	 * @param list<GpxFile>     $files    The rides a trip overview shows, in order.
	 */
	public function __construct(
		public readonly string $kind,
		public readonly array $errors = array(),
		public readonly array $warnings = array(),
		public readonly array $notes = array(),
		public readonly ?GpxFile $file = null,
		public readonly ?Resolved $settings = null,
		public readonly ?SiteSettings $site = null,
		public readonly array $files = array()
	) {}
}
