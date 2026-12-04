/**
 * Copies third-party runtime files into plugin/assets/vendor/ and verifies
 * them against the checksums recorded in vendor.json.
 *
 * The source is the package installed by npm, whose integrity is pinned in
 * package-lock.json, so the copied files are exactly the official release.
 *
 * Usage:
 *   node scripts/vendor.mjs verify   Fail if any vendored file differs from vendor.json, if a file that
 *                                    vendor.json doesn't list is present, or if package.json asks for
 *                                    another version (run by npm run check; code review CR-38).
 *   node scripts/vendor.mjs update   Re-copy the files and rewrite their checksums (deliberate updates only).
 */

import { createHash } from 'node:crypto';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..'
);
const manifestPath = path.join( root, 'vendor.json' );

/**
 * One vendored package.
 *
 * @typedef {Object} VendorPackage
 * @property {string}                 version Exact version expected in node_modules.
 * @property {string}                 source  Directory inside node_modules to copy from.
 * @property {string}                 target  Directory under plugin/assets/vendor/ to copy to.
 * @property {Record<string, string>} files   Relative file path to SHA-256 hex digest.
 */

/** @type {Record<string, VendorPackage>} */
const manifest = JSON.parse( readFileSync( manifestPath, 'utf8' ) );

/** @type {{devDependencies?: Record<string, string>}} */
const packageJson = JSON.parse(
	readFileSync( path.join( root, 'package.json' ), 'utf8' )
);

/**
 * SHA-256 digest of a file.
 *
 * @param {string} file Absolute path.
 * @return {string} Lowercase hex digest.
 */
function sha256( file ) {
	return createHash( 'sha256' )
		.update( readFileSync( file ) )
		.digest( 'hex' );
}

const mode = process.argv[ 2 ];
let failures = 0;

for ( const [ name, pkg ] of Object.entries( manifest ) ) {
	const target = path.join( root, 'plugin/assets/vendor', pkg.target );

	if ( mode === 'update' ) {
		const installed = JSON.parse(
			readFileSync(
				path.join( root, 'node_modules', name, 'package.json' ),
				'utf8'
			)
		).version;

		if ( installed !== pkg.version ) {
			process.stderr.write(
				`${ name }: installed ${ installed }, vendor.json expects ${ pkg.version }.\n`
			);
			process.exit( 1 );
		}

		for ( const file of Object.keys( pkg.files ) ) {
			const to = path.join( target, file );
			mkdirSync( path.dirname( to ), { recursive: true } );
			copyFileSync(
				path.join( root, 'node_modules', name, pkg.source, file ),
				to
			);
			pkg.files[ file ] = sha256( to );
		}
	} else if ( mode === 'verify' ) {
		const wanted = packageJson.devDependencies?.[ name ];

		if ( wanted !== pkg.version ) {
			process.stderr.write(
				`${ name }: package.json asks for ${ wanted }, vendor.json records ${ pkg.version }.\n`
			);
			failures++;
		}

		for ( const [ file, expected ] of Object.entries( pkg.files ) ) {
			const actual = existsSync( path.join( target, file ) )
				? sha256( path.join( target, file ) )
				: 'missing';

			if ( actual !== expected ) {
				process.stderr.write(
					`${ name } ${ file }: checksum ${ actual }, expected ${ expected }.\n`
				);
				failures++;
			}
		}
	} else {
		process.stderr.write( 'Usage: vendor.mjs verify|update\n' );
		process.exit( 2 );
	}
}

if ( mode === 'verify' ) {
	const vendorRoot = path.join( root, 'plugin/assets/vendor' );
	const listed = new Set(
		Object.values( manifest ).flatMap( ( pkg ) =>
			Object.keys( pkg.files ).map( ( file ) =>
				path.join( pkg.target, file )
			)
		)
	);

	// Anything else would ship unchecked. The empty index.php files are the
	// plugin's own guard against directory listings (code review CR-22); each
	// must be the standard one, so no code can hide in one (SR-48).
	const emptyIndex = readFileSync( path.join( root, 'plugin/index.php' ) );

	for ( const entry of readdirSync( vendorRoot, {
		recursive: true,
		withFileTypes: true,
	} ) ) {
		const relative = path.relative(
			vendorRoot,
			path.join( entry.parentPath, entry.name )
		);

		if (
			entry.name === 'index.php' &&
			! readFileSync( path.join( vendorRoot, relative ) ).equals(
				emptyIndex
			)
		) {
			process.stderr.write(
				`plugin/assets/vendor/${ relative }: not the standard empty index.php.\n`
			);
			failures++;
		} else if (
			! entry.isDirectory() &&
			entry.name !== 'index.php' &&
			! listed.has( relative )
		) {
			process.stderr.write(
				`plugin/assets/vendor/${ relative }: not listed in vendor.json.\n`
			);
			failures++;
		}
	}
}

if ( mode === 'update' ) {
	writeFileSync(
		manifestPath,
		JSON.stringify( manifest, null, '\t' ) + '\n'
	);
	process.stdout.write(
		'Vendored files copied and checksums recorded in vendor.json.\n'
	);
} else if ( failures > 0 ) {
	process.exit( 1 );
} else {
	process.stdout.write( 'Vendored files match vendor.json.\n' );
}
