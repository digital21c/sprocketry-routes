/**
 * Shortcode check page: checks the contents of every GPX file the listed
 * maps use, adds what it finds to those maps, then re-sorts the list and
 * updates the summary (shortcode check design note, decision Q3).
 *
 * The server has already listed every map with its shortcode and file
 * problems. This module only adds "Data" problems and file errors found by
 * reading the files, using the same checks as the maps themselves.
 *
 * @module admin/check-page
 */

import { fetchText, mapLimited, reasonText } from '../lib/reasons.js';
import { checkGpxText } from '../lib/file-check.js';
import { fill } from '../lib/format.js';
import { warningMessages } from '../lib/warnings.js';

/** @typedef {import('../lib/file-check.js').FileCheck} FileCheck */

/**
 * Severity ranks, worst first; the same as the server's.
 *
 * @type {Readonly<Record<'error'|'warning'|'data'|'note', number>>}
 */
export const RANKS = Object.freeze( {
	error: 4,
	warning: 3,
	data: 2,
	note: 1,
} );

/**
 * Collaborators, injectable for tests.
 *
 * @typedef {Object} CheckPageDependencies
 * @property {(url: string) => Promise<string>} [fetchText] Loads a file.
 * @property {() => number}                     [now]       Current time in ms.
 */

/**
 * Reads the page's text and locale from its JSON data block.
 *
 * @param {Element} root Page root.
 * @return {{strings: Record<string, string>, locale: string}} Translated text, and the site's BCP 47 language tag ("en" if absent).
 */
function readConfig( root ) {
	try {
		const config = JSON.parse(
			root.querySelector( '.spr-routes-check__config' )?.textContent ?? ''
		);
		/** @type {Record<string, string>} */
		const strings = {};

		for ( const [ key, value ] of Object.entries(
			config?.strings ?? {}
		) ) {
			if ( typeof value === 'string' ) {
				strings[ key ] = value;
			}
		}

		// The numbers in warnings follow the site's format, as on maps (SR-37).
		const locale =
			typeof config?.locale === 'string' ? config.locale : 'en';

		return { strings, locale };
	} catch {
		return { strings: {}, locale: 'en' };
	}
}

/**
 * Builds one problem line, as the server writes it.
 *
 * @param {'error'|'data'}         severity Severity.
 * @param {string}                 message  Message (plain text).
 * @param {Record<string, string>} strings  Translated text.
 * @return {HTMLLIElement} The line.
 */
function problemItem( severity, message, strings ) {
	const item = document.createElement( 'li' );
	const label = document.createElement( 'strong' );
	const key = severity === 'error' ? 'severityError' : 'severityData';

	item.className = `spr-routes-check__problem spr-routes-check__problem--${ severity }`;
	item.dataset.severity = severity;
	label.textContent = fill( strings.severityLabel ?? '{severity}:', {
		severity: strings[ key ] ?? severity,
	} );
	item.append( label, ` ${ message }` );

	return item;
}

/**
 * Adds a file's problems to one map's row.
 *
 * @param {HTMLTableRowElement}    row     The map's row.
 * @param {FileCheck}              check   What is wrong with its file.
 * @param {Record<string, string>} strings Translated text.
 * @param {string}                 locale  BCP 47 language tag for the numbers.
 */
function addFileProblems( row, check, strings, locale ) {
	const list = row.querySelector( '.spr-routes-check__problems' );

	if ( ! list ) {
		return;
	}

	/** @type {HTMLLIElement[]} */
	const items = [];
	let rank = Number( row.dataset.rank ?? 0 );

	if ( check.error !== null ) {
		items.push(
			problemItem(
				'error',
				fill( strings.invalidFile ?? '{reason}', {
					reason: check.error,
				} ),
				strings
			)
		);
		rank = Math.max( rank, RANKS.error );
	}

	for ( const message of warningMessages(
		check.warnings,
		strings,
		locale
	) ) {
		items.push( problemItem( 'data', message, strings ) );
		rank = Math.max( rank, RANKS.data );
	}

	if ( items.length > 0 ) {
		list.querySelector( '.spr-routes-check__none' )?.remove();
		list.append( ...items );
		row.dataset.rank = String( rank );
	}
}

/**
 * Re-sorts the post groups worst first, keeping the order of equals.
 *
 * @param {HTMLTableElement} table The table.
 */
function sortPosts( table ) {
	const groups = [ ...table.tBodies ];

	for ( const group of groups ) {
		const ranks = [ ...group.rows ].map( ( row ) =>
			Number( row.dataset.rank ?? 0 )
		);

		group.dataset.rank = String(
			ranks.reduce( ( worst, rank ) => Math.max( worst, rank ), 0 )
		);
	}

	groups
		.sort(
			( a, b ) =>
				Number( b.dataset.rank ?? 0 ) - Number( a.dataset.rank ?? 0 )
		)
		.forEach( ( group ) => table.append( group ) );
}

/**
 * Shows only maps with problems, or every map.
 *
 * @param {Element} root    Page root.
 * @param {boolean} showAll Whether to show maps without problems too.
 */
function applyFilter( root, showAll ) {
	for ( const row of root.querySelectorAll( 'tr.spr-routes-check__map' ) ) {
		if ( row instanceof HTMLElement ) {
			row.hidden =
				! showAll &&
				! row.querySelector( '.spr-routes-check__problem' );
		}
	}
}

/**
 * The summary line, worded as the server words it.
 *
 * @param {Element}                root    Page root.
 * @param {Record<string, string>} strings Translated text.
 * @return {string} Summary.
 */
export function summaryText( root, strings ) {
	/**
	 * Counts problem lines of one severity.
	 *
	 * @param {string} severity Severity.
	 * @return {number} Count.
	 */
	const count = ( severity ) =>
		root.querySelectorAll( `li[data-severity="${ severity }"]` ).length;
	const counts = {
		errors: count( 'error' ),
		warnings: count( 'warning' ),
		data: count( 'data' ),
		notes: count( 'note' ),
	};
	const totals = fill( strings.summaryTotals ?? '', {
		posts: root.querySelectorAll( 'tbody.spr-routes-check__post' ).length,
		maps: root.querySelectorAll( 'tr.spr-routes-check__map' ).length,
	} );
	const problems =
		counts.errors + counts.warnings + counts.data === 0
			? ( strings.summaryNone ?? '' )
			: fill( strings.summaryCounts ?? '', counts );
	const notes =
		counts.notes > 0
			? ` ${ fill( strings.summaryNotes ?? '', counts ) }`
			: '';

	return `${ totals } ${ problems }${ notes }`;
}

/**
 * Initialises the page.
 *
 * @param {Element}               root           Page root (.spr-routes-check).
 * @param {CheckPageDependencies} [dependencies] Collaborators.
 * @return {Promise<void>} Resolves once every file has been checked.
 */
export async function initCheckPage( root, dependencies = {} ) {
	const table = root.querySelector( 'table.spr-routes-check__table' );

	if ( ! ( table instanceof HTMLTableElement ) ) {
		return;
	}

	const load = dependencies.fetchText ?? fetchText;
	const now = dependencies.now ?? Date.now;
	const { strings, locale } = readConfig( root );
	const status = root.querySelector( '.spr-routes-check__files' );
	const summary = root.querySelector( '.spr-routes-check__summary' );
	const toggle = root.querySelector( '.spr-routes-check__toggle' );
	const showAll = root.querySelector( '#spr-routes-check-all' );

	if (
		toggle instanceof HTMLElement &&
		showAll instanceof HTMLInputElement
	) {
		toggle.hidden = false;
		showAll.addEventListener( 'change', () =>
			applyFilter( root, showAll.checked )
		);
	}

	/** @type {Map<string, HTMLTableRowElement[]>} */
	const byFile = new Map();

	for ( const row of table.querySelectorAll( 'tr[data-file]' ) ) {
		const url = row.getAttribute( 'data-file' ) ?? '';

		if ( row instanceof HTMLTableRowElement && url !== '' ) {
			byFile.set( url, [ ...( byFile.get( url ) ?? [] ), row ] );
		}
	}

	if ( status ) {
		status.textContent = fill( strings.checkingFiles ?? '', {
			count: byFile.size,
		} );
	}

	// Each file is read and checked once, however many maps use it, and a
	// few files at a time (SR-29).
	await mapLimited( [ ...byFile ], async ( [ url, rows ] ) => {
		/** @type {FileCheck} */
		let check;

		try {
			check = checkGpxText( await load( url ), now(), strings );
		} catch ( error ) {
			// Explained in the site's language (code review CR-13).
			check = { error: reasonText( error, strings ), warnings: [] };
		}

		rows.forEach( ( row ) =>
			addFileProblems( row, check, strings, locale )
		);
	} );

	sortPosts( table );
	applyFilter( root, showAll instanceof HTMLInputElement && showAll.checked );

	if ( summary ) {
		summary.textContent = summaryText( root, strings );
	}

	if ( status ) {
		status.textContent = strings.filesChecked ?? '';
	}
}
