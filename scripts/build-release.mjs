/**
 * Builds the installable plugin zip: dist/sprocketry-routes-<version>.zip.
 *
 * The zip contains exactly the files under plugin/ (the release allowlist),
 * inside a sprocketry-routes/ folder. Dev tooling, tests and config never
 * ship (CLAUDE.md, "Dependencies and release"). Run `npm run check` first.
 *
 * Usage: npm run build
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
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
	filter: ( file ) => ! FORBIDDEN.test( path.relative( source, file ) ),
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
