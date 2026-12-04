/**
 * Unit tests for scripts/release-files.mjs (security review SR-47).
 */

import { describe, expect, it } from 'vitest';

import {
	parseLsFiles,
	releaseProblems,
} from '../../../../scripts/release-files.mjs';

describe( 'parseLsFiles', () => {
	it( 'reads modes and paths from `git ls-files -s -z`, relative to plugin/', () => {
		expect(
			parseLsFiles(
				'100644 aaa 0\tplugin/a.php\u0000120000 bbb 0\tplugin/src/link\u0000'
			)
		).toEqual( [
			{ path: 'a.php', mode: '100644' },
			{ path: 'src/link', mode: '120000' },
		] );
	} );
} );

describe( 'releaseProblems', () => {
	const tracked = [
		{ path: 'sprocketry-routes.php', mode: '100644' },
		{ path: 'src/Plugin.php', mode: '100644' },
	];

	it( 'accepts a release that holds exactly the committed files', () => {
		expect(
			releaseProblems( tracked, [
				'src/Plugin.php',
				'sprocketry-routes.php',
			] )
		).toEqual( [] );
	} );

	it( 'reports links, hidden or test files, and any difference', () => {
		expect(
			releaseProblems(
				[
					...tracked,
					{ path: 'src/link', mode: '120000' },
					{ path: 'assets/.DS_Store', mode: '100644' },
					{ path: 'assets/js/a.test.js', mode: '100644' },
				],
				[ 'sprocketry-routes.php', 'Thumbs.db' ]
			)
		).toEqual( [
			'a link: src/link',
			'a file that must not ship: assets/.DS_Store',
			'a file that must not ship: assets/js/a.test.js',
			'not in the commit: Thumbs.db',
			'missing from the release: src/Plugin.php',
			'missing from the release: src/link',
			'missing from the release: assets/.DS_Store',
			'missing from the release: assets/js/a.test.js',
		] );
	} );
} );
