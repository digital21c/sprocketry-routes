/**
 * Builds the installable plugin zip: dist/sprocketry-routes-<version>.zip.
 *
 * The zip contains exactly the files under plugin/ (the release allowlist),
 * inside a sprocketry-routes/ folder. Dev tooling, tests and config never
 * ship (CLAUDE.md, "Dependencies and release"). Run `npm run check` first.
 *
 * The build refuses to run when plugin/ has uncommitted or untracked
 * changes, or when the vendored files don't match vendor.json (code review
 * finding CR-14: a 0.7.0 zip was once built before the last fixes). The
 * files come from the commit itself (`git archive`), never the working
 * folder, so files Git ignores can't ship; the zip's file list is compared
 * with the commit's, links and hidden or test files are refused, and every
 * file gets the same permissions (security review SR-47).
 *
 * Usage: npm run build
 */

import { spawnSync } from 'node:child_process';
import {
	chmodSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { parseLsFiles, releaseProblems } from './release-files.mjs';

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

/**
 * Every file under a folder, relative to it, giving files 644 and folders
 * 755 on the way, so the zip carries no group-writable permissions.
 *
 * @param {string} folder Folder.
 * @param {string} [base] Path of the folder relative to the top.
 * @return {string[]} Relative paths of its files.
 */
function filesIn( folder, base = '' ) {
	chmodSync( folder, 0o755 );

	return readdirSync( folder, { withFileTypes: true } ).flatMap(
		( entry ) => {
			const relative =
				base === '' ? entry.name : `${ base }/${ entry.name }`;
			const full = path.join( folder, entry.name );

			if ( entry.isDirectory() ) {
				return filesIn( full, relative );
			}

			chmodSync( full, 0o644 );
			return [ relative ];
		}
	);
}

const listed = spawnSync( 'git', [ 'ls-files', '-s', '-z', '--', 'plugin' ], {
	cwd: root,
	encoding: 'utf8',
} );

if ( listed.status !== 0 ) {
	fail( 'could not list the committed files in plugin/.' );
}

const archive = spawnSync(
	'git',
	[ 'archive', '--format=tar', 'HEAD:plugin' ],
	{ cwd: root, maxBuffer: 256 * 1024 * 1024 }
);

if ( archive.status !== 0 ) {
	fail( 'git archive failed.' );
}

rmSync( staging, { recursive: true, force: true } );
mkdirSync( path.join( staging, SLUG ), { recursive: true } );

const extract = spawnSync( 'tar', [ '-x', '-C', path.join( staging, SLUG ) ], {
	input: archive.stdout,
	stdio: [ 'pipe', 'inherit', 'inherit' ],
} );

if ( extract.status !== 0 ) {
	fail( 'could not unpack the committed files.' );
}

const problems = releaseProblems(
	parseLsFiles( listed.stdout ),
	filesIn( path.join( staging, SLUG ) )
);

if ( problems.length > 0 ) {
	rmSync( staging, { recursive: true, force: true } );
	fail(
		`the release would not match the commit:\n${ problems.join( '\n' ) }`
	);
}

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
