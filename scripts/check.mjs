/**
 * Runs every quality check in order: the project's definition of done
 * (CLAUDE.md, "Definition of done"). Stops at the first failure.
 *
 * Usage: npm run check
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';

import { differences, fingerprint } from './fixture-guard.mjs';

/** Committed fixtures the end-to-end tests must leave untouched. */
const FIXTURES = path.resolve( 'tests/fixtures' );

/**
 * Each step is a label and an npm script defined in package.json.
 *
 * @type {Array<[string, string]>}
 */
const STEPS = [
	[ 'PHP coding standards', 'lint:php' ],
	[ 'PHP static analysis', 'analyse:php' ],
	[ 'JavaScript lint', 'lint:js' ],
	[ 'Formatting', 'format:check' ],
	[ 'CSS lint', 'lint:css' ],
	[ 'JavaScript type check', 'typecheck' ],
	[ 'PHP unit tests and coverage', 'test:php' ],
	[ 'JavaScript unit tests and coverage', 'test:js' ],
	[ 'End-to-end tests', 'test:e2e' ],
	[ 'Vendored file checksums', 'vendor:verify' ],
	[ 'Dependency audit', 'audit' ],
];

const started = Date.now();

for ( const [ index, [ label, script ] ] of STEPS.entries() ) {
	process.stdout.write(
		`\n=== [${ index + 1 }/${ STEPS.length }] ${ label } (npm run ${ script }) ===\n`
	);

	const before = script === 'test:e2e' ? fingerprint( FIXTURES ) : null;
	const result = spawnSync( 'npm', [ 'run', '--silent', script ], {
		stdio: 'inherit',
	} );

	if ( result.status !== 0 ) {
		process.stderr.write( `\nCHECK FAILED at: ${ label }\n` );
		process.exit( result.status ?? 1 );
	}

	// Checked after the step, once the test site's server has stopped.
	const changed = before
		? differences( before, fingerprint( FIXTURES ) )
		: [];

	if ( changed.length > 0 ) {
		process.stderr.write(
			`\nCHECK FAILED at: ${ label }: the tests changed the committed fixtures:\n${ changed.join(
				'\n'
			) }\n`
		);
		process.exit( 1 );
	}
}

const seconds = Math.round( ( Date.now() - started ) / 1000 );

process.stdout.write(
	`\nALL ${ STEPS.length } CHECKS PASSED in ${ seconds } s.\n`
);
