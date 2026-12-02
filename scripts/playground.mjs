/**
 * Starts a local WordPress in WordPress Playground with the plugin mounted.
 *
 * Used for manual testing and demos (`npm run wp`) and by Playwright for the
 * end-to-end tests. WordPress runs on PHP 8.3 to match the live host, with
 * WP_DEBUG on so PHP errors appear in pages and fail the tests.
 *
 * The GPX library is a fresh copy of tests/fixtures/uploads/gpx/ in
 * .playground/<port>/gpx/, so uploads and the .htaccess the plugin writes never
 * touch the committed fixtures. End-to-end tests read that copy to check what
 * the plugin wrote.
 *
 * Usage: node scripts/playground.mjs [--port <number>]
 */

import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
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

/**
 * Folder holding this server's copy of the GPX library.
 *
 * @param {string} forPort Server port.
 * @return {string} Absolute path.
 */
function libraryCopy( forPort ) {
	return path.join( root, '.playground', forPort, 'gpx' );
}

const library = libraryCopy( port );

rmSync( library, { recursive: true, force: true } );
mkdirSync( path.dirname( library ), { recursive: true } );
cpSync( path.join( root, 'tests/fixtures/uploads/gpx' ), library, {
	recursive: true,
} );

const args = [
	'server',
	`--php=${ PHP_VERSION }`,
	`--wp=${ WORDPRESS_VERSION }`,
	`--port=${ port }`,
	`--mount=${ path.join( root, 'plugin' ) }:/wordpress/wp-content/plugins/sprocketry-routes`,
	// Test GPX library: this server's fresh copy of the fixtures (the real
	// Kenting Loop ride plus synthetic edge cases). Mounting the copy, never
	// the fixtures themselves, keeps uploads out of the repository.
	`--mount=${ library }:/wordpress/wp-content/uploads/gpx`,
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
