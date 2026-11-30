/**
 * Fails the build when PHP line coverage is below a threshold.
 *
 * PHPUnit reports coverage but cannot enforce a minimum, so this reads the
 * project totals from its Clover XML report.
 *
 * Usage: node scripts/check-php-coverage.mjs <clover.xml> <minimum-percent>
 */

import { readFileSync } from 'node:fs';

const [ file, minimumArg ] = process.argv.slice( 2 );
const minimum = Number( minimumArg );

if ( ! file || ! Number.isFinite( minimum ) || minimum < 0 || minimum > 100 ) {
	process.stderr.write(
		'Usage: check-php-coverage.mjs <clover.xml> <minimum-percent 0-100>\n'
	);
	process.exit( 2 );
}

const xml = readFileSync( file, 'utf8' );

// The project-wide totals are the last <metrics> element in the report.
const allMetrics = [ ...xml.matchAll( /<metrics\b[^>]*>/g ) ];
const projectMetrics = allMetrics.at( -1 )?.[ 0 ] ?? '';

/**
 * Reads a numeric attribute from the project <metrics> element.
 *
 * @param {string} name Attribute name.
 * @return {number} The value, or NaN if absent.
 */
function attribute( name ) {
	const match = projectMetrics.match( new RegExp( `\\b${ name }="(\\d+)"` ) );

	return match?.[ 1 ] === undefined ? Number.NaN : Number( match[ 1 ] );
}

const statements = attribute( 'statements' );
const covered = attribute( 'coveredstatements' );

if ( ! Number.isFinite( statements ) || ! Number.isFinite( covered ) ) {
	process.stderr.write(
		`PHP coverage: could not read totals from ${ file }.\n`
	);
	process.exit( 1 );
}

// No measured code would make any threshold pass vacuously.
if ( statements === 0 ) {
	process.stderr.write(
		'PHP coverage: no executable lines were measured.\n'
	);
	process.exit( 1 );
}

const percent = ( covered / statements ) * 100;
const summary = `PHP line coverage ${ percent.toFixed( 2 ) } % (${ covered }/${ statements }), minimum ${ minimum } %`;

if ( percent < minimum ) {
	process.stderr.write( `${ summary }: FAILED\n` );
	process.exit( 1 );
}

process.stdout.write( `${ summary }: OK\n` );
