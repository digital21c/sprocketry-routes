/**
 * Builds the installable plugin zip: dist/sprocketry-routes-<version>.zip.
 *
 * The zip contains exactly the files under plugin/ (the release allowlist),
 * inside a sprocketry-routes/ folder. Dev tooling, tests and config never
 * ship (CLAUDE.md, "Dependencies and release"). Run `npm run check` first.
 *
 * The build refuses to run when plugin/ has uncommitted or untracked
 * changes, when the vendored files don't match vendor.json, or when plugin/
 * contains a symbolic link, so a zip always matches a commit exactly (code
 * review finding CR-14: a 0.7.0 zip was once built before the last fixes).
 *
 * Usage: npm run build
 */

import { spawnSync } from 'node:child_process';
import { cpSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SLUG = 'sprocketry-routes';
const root = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..'
);
const source = path.join( root, 'plugin' );
const dist = path.join( root, 'dist' );
const staging = path.join( dist, 'staging' );

/**
 * Stops the build with a message.
 *
 * @param {string} message What is wrong.
 * @return {never} Never returns.
 */
function fail( message ) {
	process.stderr.write( `build: ${ message }\n` );
	process.exit( 1 );
}

const status = spawnSync(
	'git',
	[ 'status', '--porcelain', '--untracked-files=all', '--', 'plugin' ],
	{ cwd: root, encoding: 'utf8' }
);

if ( status.status !== 0 ) {
	fail( 'could not ask git whether plugin/ is committed.' );
}

if ( status.stdout.trim() !== '' ) {
	fail(
		`plugin/ has uncommitted changes; commit them first:\n${ status.stdout }`
	);
}

const vendor = spawnSync(
	process.execPath,
	[ path.join( root, 'scripts/vendor.mjs' ), 'verify' ],
	{ cwd: root, stdio: 'inherit' }
);

if ( vendor.status !== 0 ) {
	fail( 'the vendored files do not match vendor.json.' );
}

const header = readFileSync( path.join( source, `${ SLUG }.php` ), 'utf8' );
const version = header.match( /^\s*\*\s*Version:\s*(\S+)\s*$/m )?.[ 1 ];

if ( ! version || ! /^\d+\.\d+\.\d+$/.test( version ) ) {
	process.stderr.write(
		'build: could not read a semantic version from the plugin header.\n'
	);
	process.exit( 1 );
}

/** Files that must never ship even if they appear under plugin/. */
const FORBIDDEN = /(^|\/)\.|\.(test|spec)\.js$|\.map$|\.log$/;

rmSync( staging, { recursive: true, force: true } );
mkdirSync( staging, { recursive: true } );
cpSync( source, path.join( staging, SLUG ), {
	recursive: true,
	filter: ( file ) => {
		if ( lstatSync( file ).isSymbolicLink() ) {
			fail( `plugin/ must not contain links: ${ file }` );
		}

		return ! FORBIDDEN.test( path.relative( source, file ) );
	},
} );

const zipName = `${ SLUG }-${ version }.zip`;
rmSync( path.join( dist, zipName ), { force: true } );

const zip = spawnSync(
	'zip',
	[ '-r', '-X', '-q', path.join( dist, zipName ), SLUG ],
	{
		cwd: staging,
		stdio: 'inherit',
	}
);

rmSync( staging, { recursive: true, force: true } );

if ( zip.status !== 0 ) {
	process.stderr.write( 'build: zip failed.\n' );
	process.exit( zip.status ?? 1 );
}

process.stdout.write( `Built dist/${ zipName }\n` );
