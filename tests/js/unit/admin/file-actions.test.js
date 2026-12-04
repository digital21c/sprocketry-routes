/**
 * Unit tests for admin/file-actions.js (file management criteria 2–12).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { initFileActions } from '../../../../plugin/assets/js/admin/file-actions.js';

/**
 * One file's rows, as plugin/src/Admin/LibraryTable.php prints them.
 *
 * @param {number} n    Row number.
 * @param {string} file File name.
 * @return {string} HTML.
 */
function fileRows( n, file ) {
	const data = `data-category="taiwan" data-file="${ file }" data-stamp="10-${ n }"`;
	const buttons = `<p><button type="button" class="button spr-routes-admin__cancel">Cancel</button></p><div class="spr-routes-admin__panel-message" role="alert"></div>`;

	return `
	<tr class="spr-routes-admin__file" ${ data }><td id="spr-routes-file-${ n }">${ file }</td><td>
		<button type="button" class="button spr-routes-admin__open" data-panel="rename" aria-expanded="false" aria-controls="spr-routes-form-${ n }">Rename</button>
		<button type="button" class="button spr-routes-admin__open" data-panel="move" aria-expanded="false" aria-controls="spr-routes-form-${ n }">Move</button>
		<button type="button" class="button spr-routes-admin__open" data-panel="delete" aria-expanded="false" aria-controls="spr-routes-form-${ n }">Delete</button>
	</td></tr>
	<tr class="spr-routes-admin__form-row" id="spr-routes-form-${ n }" ${ data } hidden><td>
		<div class="spr-routes-admin__panel" data-panel="rename" hidden>
			<input type="text" class="spr-routes-admin__field" value="${ file }">
			<button type="button" class="button spr-routes-admin__confirm" data-action="rename">Rename</button>${ buttons }
		</div>
		<div class="spr-routes-admin__panel" data-panel="move" hidden>
			<select class="spr-routes-admin__field"><option value="japan">Japan</option></select>
			<button type="button" class="button spr-routes-admin__confirm" data-action="move">Move</button>${ buttons }
		</div>
		<div class="spr-routes-admin__panel" data-panel="delete" hidden>
			<p>Posts show this file.</p>${ buttons }
		</div>
	</td></tr>`;
}

/**
 * The library with two files and one deleted file.
 *
 * @return {HTMLElement} Page root.
 */
function page() {
	const root = document.createElement( 'div' );

	// eslint-disable-next-line no-unsanitized/property -- fixed test markup.
	root.innerHTML = `<table><tbody>${ fileRows( 1, 'ride.gpx' ) }${ fileRows(
		2,
		'spare.gpx'
	) }</tbody></table>
	<table><tbody>
		<tr class="spr-routes-admin__deleted-file" data-category="taiwan" data-id="0123456789abcdef"><td>old.gpx</td><td>
			<button type="button" class="button spr-routes-admin__confirm" data-action="restore">Restore</button>
			<button type="button" class="button spr-routes-admin__open" data-panel="purge" aria-expanded="false" aria-controls="spr-routes-purge-0">Delete permanently</button>
			<div class="spr-routes-admin__panel-message" role="alert"></div>
		</td></tr>
		<tr class="spr-routes-admin__form-row" id="spr-routes-purge-0" data-category="taiwan" data-id="0123456789abcdef" hidden><td>
			<div class="spr-routes-admin__panel" data-panel="purge" hidden>
				<button type="button" class="button spr-routes-admin__confirm" data-action="purge">Delete permanently</button>
				<p><button type="button" class="button spr-routes-admin__cancel">Cancel</button></p><div class="spr-routes-admin__panel-message" role="alert"></div>
			</div>
		</td></tr>
	</tbody></table>`;
	document.body.append( root );

	return root;
}

/**
 * Starts the module with stand-ins.
 *
 * @param {(url: string, init: Record<string, unknown>) => Promise<unknown>} [reply] Network stand-in.
 * @return {{root: HTMLElement, fetch: import('vitest').Mock, reload: import('vitest').Mock}} Page and spies.
 */
function start( reply ) {
	const root = page();
	const fetch = vi.fn(
		reply ??
			( async () => ( {
				ok: true,
				status: 200,
				json: async () => ( { status: 'done' } ),
			} ) )
	);
	const reload = vi.fn();

	initFileActions( root, {
		fetch: /** @type {typeof globalThis.fetch} */ (
			/** @type {unknown} */ ( fetch )
		),
		reload,
		url: 'https://example.test/wp-json/sprocketry-routes/v1/files',
		nonce: 'nonce123',
		strings: {
			actionFailed:
				'The action could not be completed. Reload the page and try again.',
		},
	} );

	return { root, fetch, reload };
}

/**
 * Finds a button by its text within a part of the page.
 *
 * @param {Element} scope Where to look.
 * @param {string}  text  Button text.
 * @param {number}  [nth] Which match, from 0.
 * @return {HTMLButtonElement} The button.
 */
function button( scope, text, nth = 0 ) {
	const found = [ ...scope.querySelectorAll( 'button' ) ].filter(
		( candidate ) => candidate.textContent?.trim() === text
	)[ nth ];

	if ( ! ( found instanceof HTMLButtonElement ) ) {
		throw new Error( `no button "${ text }"` );
	}

	return found;
}

/**
 * A form row by id.
 *
 * @param {HTMLElement} root Page root.
 * @param {string}      id   Row id.
 * @return {HTMLElement} The row.
 */
function row( root, id ) {
	return /** @type {HTMLElement} */ ( root.querySelector( `#${ id }` ) );
}

/**
 * A file's own row.
 *
 * @param {HTMLElement} root Page root.
 * @param {string}      file File name.
 * @return {HTMLElement} The row.
 */
function fileRow( root, file ) {
	return /** @type {HTMLElement} */ (
		root.querySelector( `tr.spr-routes-admin__file[data-file="${ file }"]` )
	);
}

afterEach( () => {
	document.body.replaceChildren();
} );

describe( 'initFileActions', () => {
	it( 'opens one form at a time, below its file, with the keyboard focus in it (criterion 2)', () => {
		const { root } = start();
		const rename = button( root, 'Rename' );
		const form = row( root, 'spr-routes-form-1' );

		rename.click();

		expect( form.hidden ).toBe( false );
		expect(
			/** @type {HTMLElement} */ (
				form.querySelector( '[data-panel="rename"]' )
			).hidden
		).toBe( false );
		expect(
			/** @type {HTMLElement} */ (
				form.querySelector( '[data-panel="move"]' )
			).hidden
		).toBe( true );
		expect( rename.getAttribute( 'aria-expanded' ) ).toBe( 'true' );
		expect( document.activeElement ).toBe(
			form.querySelector( '.spr-routes-admin__field' )
		);

		// Another file's form replaces it.
		button( fileRow( root, 'spare.gpx' ), 'Move' ).click();
		expect( form.hidden ).toBe( true );
		expect( rename.getAttribute( 'aria-expanded' ) ).toBe( 'false' );
		expect( row( root, 'spr-routes-form-2' ).hidden ).toBe( false );
	} );

	it( 'closes with Cancel, Escape or its own button, giving the focus back (criterion 2)', () => {
		const { root } = start();
		const del = button( root, 'Delete' );
		const form = row( root, 'spr-routes-form-1' );

		del.click();
		expect( document.activeElement ).toBe( button( form, 'Cancel', 2 ) );
		button( form, 'Cancel', 2 ).click();
		expect( form.hidden ).toBe( true );
		expect( document.activeElement ).toBe( del );

		del.click();
		/** @type {HTMLElement} */ (
			form.querySelector(
				'[data-panel="delete"] .spr-routes-admin__cancel'
			)
		).dispatchEvent(
			new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } )
		);
		expect( form.hidden ).toBe( true );
		expect( del.getAttribute( 'aria-expanded' ) ).toBe( 'false' );

		del.click();
		del.click();
		expect( form.hidden ).toBe( true );

		// Other keys and clicks elsewhere do nothing.
		del.click();
		form.dispatchEvent(
			new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true } )
		);
		root.querySelector( 'td' )?.click();
		expect( form.hidden ).toBe( false );
	} );

	// The name goes as typed, spaces included, so the server's message
	// explains them instead of their being trimmed silently (SR-44).
	it( 'sends a rename with the file, its stamp and the new name as typed, then reloads (criterion 3)', async () => {
		const { root, fetch, reload } = start();

		button( root, 'Rename' ).click();
		const form = row( root, 'spr-routes-form-1' );
		/** @type {HTMLInputElement} */ (
			form.querySelector( '.spr-routes-admin__field' )
		).value = '  Kenting.gpx ';
		button( form, 'Rename' ).click();

		await vi.waitFor( () => expect( reload ).toHaveBeenCalled() );
		expect( fetch ).toHaveBeenCalledWith(
			'https://example.test/wp-json/sprocketry-routes/v1/files',
			{
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': 'nonce123',
				},
				body: JSON.stringify( {
					action: 'rename',
					category: 'taiwan',
					file: 'ride.gpx',
					stamp: '10-1',
					id: '',
					name: '  Kenting.gpx ',
				} ),
			}
		);
	} );

	it( 'sends a move with the chosen category (criterion 5)', async () => {
		const { root, fetch } = start();

		button( fileRow( root, 'spare.gpx' ), 'Move' ).click();
		button( row( root, 'spr-routes-form-2' ), 'Move' ).click();

		await vi.waitFor( () => expect( fetch ).toHaveBeenCalled() );
		expect(
			JSON.parse( String( fetch.mock.calls[ 0 ]?.[ 1 ]?.body ) )
		).toMatchObject( {
			action: 'move',
			file: 'spare.gpx',
			target: 'japan',
		} );
	} );

	it( 'shows a refusal and the posts it names, as text, where it happened (criteria 4, 10)', async () => {
		const { root, reload } = start( async () => ( {
			ok: false,
			status: 409,
			json: async () => ( {
				status: 'refused',
				message: 'A file called "<b>x</b>" is already there.',
				posts: [
					{ title: 'Day <1>', edit: 'https://example.test/edit?1' },
					{ title: 'Trick', edit: 'javascript:alert(1)' },
					{ title: 5, edit: 'x' },
				],
			} ),
		} ) );

		button( root, 'Rename' ).click();
		const form = row( root, 'spr-routes-form-1' );
		const confirm = button( form, 'Rename' );
		confirm.click();

		const area = /** @type {HTMLElement} */ (
			form.querySelector(
				'[data-panel="rename"] .spr-routes-admin__panel-message'
			)
		);

		await vi.waitFor( () => expect( area.textContent ).not.toBe( '' ) );
		expect( area.querySelector( 'p' )?.textContent ).toBe(
			'A file called "<b>x</b>" is already there.'
		);
		expect(
			[ ...area.querySelectorAll( 'a' ) ].map( ( a ) => [
				a.textContent,
				a.getAttribute( 'href' ),
			] )
		).toEqual( [ [ 'Day <1>', 'https://example.test/edit?1' ] ] );
		// A post without a web address (one the user can't edit, SR-15) is plain text.
		expect(
			[ ...area.querySelectorAll( 'li' ) ].map( ( li ) => li.textContent )
		).toEqual( [ 'Day <1>', 'Trick' ] );
		expect( area.querySelector( 'b' ) ).toBeNull();
		expect( confirm.disabled ).toBe( false );
		expect( reload ).not.toHaveBeenCalled();

		// Closing the form clears the message.
		button( form, 'Cancel' ).click();
		expect( area.textContent ).toBe( '' );
	} );

	it( 'says so when the reply is unreadable or the network fails', async () => {
		let attempt = 0;
		const { root } = start( async () => {
			attempt++;

			if ( attempt === 1 ) {
				return { ok: false, status: 500, json: async () => 'odd' };
			}

			throw new Error( 'offline' );
		} );
		const restore = button( root, 'Restore' );
		const area = /** @type {HTMLElement} */ (
			restore
				.closest( 'td' )
				?.querySelector( '.spr-routes-admin__panel-message' )
		);

		restore.click();
		await vi.waitFor( () =>
			expect( area.textContent ).toBe(
				'The action could not be completed. Reload the page and try again.'
			)
		);

		area.replaceChildren();
		restore.click();
		await vi.waitFor( () =>
			expect( area.textContent ).toBe(
				'The action could not be completed. Reload the page and try again.'
			)
		);
	} );

	it( 'restores and purges a deleted file by its id (criterion 11)', async () => {
		const { root, fetch } = start();

		button( root, 'Restore' ).click();
		button( root, 'Delete permanently' ).click();
		button(
			row( root, 'spr-routes-purge-0' ),
			'Delete permanently'
		).click();

		await vi.waitFor( () => expect( fetch ).toHaveBeenCalledTimes( 2 ) );
		expect(
			fetch.mock.calls.map( ( call ) =>
				JSON.parse( String( call[ 1 ]?.body ) )
			)
		).toEqual( [
			{
				action: 'restore',
				category: 'taiwan',
				file: '',
				stamp: '',
				id: '0123456789abcdef',
			},
			{
				action: 'purge',
				category: 'taiwan',
				file: '',
				stamp: '',
				id: '0123456789abcdef',
			},
		] );
	} );

	it( 'ignores buttons whose form or data is missing', () => {
		const { root, fetch } = start();
		const stray = document.createElement( 'button' );
		const orphan = document.createElement( 'button' );

		stray.className = 'spr-routes-admin__open';
		stray.setAttribute( 'aria-controls', 'nowhere' );
		orphan.className = 'spr-routes-admin__confirm';
		root.append( stray, orphan );

		stray.click();
		orphan.click();

		expect( fetch ).not.toHaveBeenCalled();
	} );
} );
