/**
 * Starts a local WordPress in WordPress Playground with the plugin mounted.
 *
 * Used for manual testing and demos (`npm run wp`) and by Playwright for the
 * end-to-end tests. WordPress runs on PHP 8.3 to match the live host, with
 * WP_DEBUG on so PHP errors appear in pages and fail the tests.
 *
 * Usage: node scripts/playground.mjs [--port <number>]
 */

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..'
);

/** WordPress version matching the live site; PHP version matching the live host. */
const WORDPRESS_VERSION = '7.1';
const PHP_VERSION = '8.3';

const portFlag = process.argv.indexOf( '--port' );
const port = portFlag === -1 ? '9400' : process.argv[ portFlag + 1 ];

if ( ! port || ! /^\d{2,5}$/.test( port ) ) {
	process.stderr.write( 'playground: --port needs a number.\n' );
	process.exit( 2 );
}

const args = [
	'server',
	`--php=${ PHP_VERSION }`,
	`--wp=${ WORDPRESS_VERSION }`,
	`--port=${ port }`,
	`--mount=${ path.join( root, 'plugin' ) }:/wordpress/wp-content/plugins/sprocketry-routes`,
	// Test GPX library: the real Kenting Loop ride plus synthetic edge cases.
	`--mount=${ path.join( root, 'tests/fixtures/uploads/gpx' ) }:/wordpress/wp-content/uploads/gpx`,
	`--blueprint=${ path.join( root, 'tests/e2e/blueprint.json' ) }`,
	'--define-bool',
	'WP_DEBUG',
	'true',
	'--define-bool',
	'WP_DEBUG_DISPLAY',
	'true',
];

const child = spawn(
	path.join( root, 'node_modules/.bin/wp-playground-cli' ),
	args,
	{ stdio: 'inherit' }
);

/** @type {NodeJS.Signals[]} */
const FORWARDED_SIGNALS = [ 'SIGINT', 'SIGTERM' ];

// Stop WordPress when this script is stopped (Ctrl+C or Playwright shutdown).
for ( const signal of FORWARDED_SIGNALS ) {
	process.on( signal, () => child.kill( signal ) );
}

child.on( 'exit', ( code ) => process.exit( code ?? 1 ) );
