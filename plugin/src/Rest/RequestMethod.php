<?php
/**
 * The HTTP method the browser really used.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rest;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * WordPress's REST server routes a GET with "?_method=POST", or with an
 * X-HTTP-Method-Override header, to a POST handler. Every state change must
 * be a real POST (CLAUDE.md, "Every state-changing request"), so the
 * plugin's handlers check the method the request actually arrived with
 * (security review SR-14).
 */
final class RequestMethod {

	/**
	 * Whether the request really arrived as POST.
	 *
	 * @return bool
	 */
	public static function is_post(): bool {
		// Compared with a fixed value only, never stored or printed.
		return isset( $_SERVER['REQUEST_METHOD'] ) && 'POST' === $_SERVER['REQUEST_METHOD'];
	}
}
