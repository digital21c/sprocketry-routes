/**
 * File management on the GPX Files page: opens each file's rename, move and
 * delete form in the row below it, sends the action, and reloads the page
 * once it is done (file management design note, section 2).
 *
 * The server renders the forms, the posts that use each file and every
 * message; this module only shows one form at a time, sends what it
 * holds, and shows a refusal where it happened. Text from the server is
 * inserted with textContent only.
 *
 * @module admin/file-actions
 */

/**
 * Collaborators and configuration.
 *
 * @typedef {Object} FileActionOptions
 * @property {typeof fetch}           fetch   HTTP client.
 * @property {() => void}             reload  Reloads the page.
 * @property {string}                 url     The file management endpoint.
 * @property {string}                 nonce   REST nonce.
 * @property {Record<string, string>} strings Translated text.
 */

/**
 * A post a refusal names, as the server sends it.
 *
 * @typedef {Object} NamedPost
 * @property {string} title Post title.
 * @property {string} edit  Link to edit the post.
 */

/** Class of the buttons that open a form. */
const OPEN = 'spr-routes-admin__open';

/** Class of the rows that hold a file's forms. */
const FORM_ROW = 'spr-routes-admin__form-row';

/**
 * Starts file management on the page.
 *
 * @param {HTMLElement}       root    Page root.
 * @param {FileActionOptions} options Collaborators and configuration.
 */
export function initFileActions( root, options ) {
	/** @type {WeakMap<Element, HTMLButtonElement>} */
	const openers = new WeakMap();

	/**
	 * Closes a form row and gives the keyboard back to its button.
	 *
	 * @param {Element} row          Form row.
	 * @param {boolean} restoreFocus Whether to focus the button that opened it.
	 */
	const close = ( row, restoreFocus ) => {
		const opener = openers.get( row );

		row.setAttribute( 'hidden', '' );
		row.querySelectorAll( '.spr-routes-admin__panel' ).forEach( ( panel ) =>
			panel.setAttribute( 'hidden', '' )
		);
		row.querySelectorAll( '.spr-routes-admin__panel-message' ).forEach(
			( message ) => message.replaceChildren()
		);
		opener?.setAttribute( 'aria-expanded', 'false' );

		if ( restoreFocus ) {
			opener?.focus();
		}
	};

	/**
	 * Opens the form a button names, closing any other.
	 *
	 * @param {HTMLButtonElement} button The button.
	 */
	const open = ( button ) => {
		const row = root.querySelector(
			`#${ CSS.escape( button.getAttribute( 'aria-controls' ) ?? '' ) }`
		);
		const panel = row?.querySelector(
			`.spr-routes-admin__panel[data-panel="${ button.dataset.panel }"]`
		);

		if ( ! row || ! panel ) {
			return;
		}

		const wasOpen =
			button.getAttribute( 'aria-expanded' ) === 'true' &&
			! row.hasAttribute( 'hidden' );

		root.querySelectorAll( `.${ FORM_ROW }:not([hidden])` ).forEach(
			( other ) => close( other, false )
		);

		if ( wasOpen ) {
			button.focus();
			return;
		}

		openers.set( row, button );
		row.removeAttribute( 'hidden' );
		panel.removeAttribute( 'hidden' );
		button.setAttribute( 'aria-expanded', 'true' );

		/** @type {HTMLElement|null} */ (
			panel.querySelector(
				'.spr-routes-admin__field, .spr-routes-admin__confirm, .spr-routes-admin__cancel'
			)
		)?.focus();
	};

	/**
	 * Shows why an action was refused, with any posts it names.
	 *
	 * @param {Element|null} area    Message area.
	 * @param {string}       message Plain text.
	 * @param {NamedPost[]}  posts   Posts to list.
	 */
	const show = ( area, message, posts ) => {
		const text = document.createElement( 'p' );

		text.textContent = message;
		area?.replaceChildren( text );

		if ( posts.length > 0 ) {
			const list = document.createElement( 'ul' );

			for ( const post of posts ) {
				const item = document.createElement( 'li' );

				// Links come from the server; only web addresses are used. A
				// post the user can't edit has none and is listed as text.
				if ( /^https?:\/\//.test( post.edit ) ) {
					const link = document.createElement( 'a' );

					link.href = post.edit;
					link.textContent = post.title;
					item.append( link );
				} else {
					item.textContent = post.title;
				}

				list.append( item );
			}

			area?.append( list );
		}
	};

	/**
	 * Sends the action a confirm button names.
	 *
	 * @param {HTMLButtonElement} button The button.
	 * @return {Promise<void>} Resolves when the reply is handled.
	 */
	const send = async ( button ) => {
		/** @type {HTMLElement|null} */
		const holder = button.closest( '[data-category]' );
		const panel = button.closest( '.spr-routes-admin__panel, td' );
		const area =
			panel?.querySelector( '.spr-routes-admin__panel-message' ) ?? null;
		/** @type {HTMLInputElement|HTMLSelectElement|null} */
		const field =
			panel?.querySelector( '.spr-routes-admin__field' ) ?? null;
		const action = button.dataset.action ?? '';

		if ( ! holder ) {
			return;
		}

		/** @type {Record<string, string>} */
		const body = {
			action,
			category: holder.dataset.category ?? '',
			file: holder.dataset.file ?? '',
			stamp: holder.dataset.stamp ?? '',
			id: holder.dataset.id ?? '',
		};

		if ( action === 'rename' ) {
			body.name = field?.value ?? '';
		} else if ( action === 'move' ) {
			body.target = field?.value ?? '';
		}

		button.disabled = true;

		try {
			const response = await options.fetch( options.url, {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': options.nonce,
				},
				body: JSON.stringify( body ),
			} );
			/** @type {{message?: unknown, posts?: unknown}} */
			const reply = await response.json().catch( () => ( {} ) );

			if ( response.ok ) {
				options.reload();
				return;
			}

			show(
				area,
				typeof reply.message === 'string'
					? reply.message
					: ( options.strings.actionFailed ?? '' ),
				Array.isArray( reply.posts )
					? reply.posts.filter(
							( post ) =>
								typeof post?.title === 'string' &&
								typeof post?.edit === 'string'
						)
					: []
			);
		} catch {
			show( area, options.strings.actionFailed ?? '', [] );
		}

		button.disabled = false;
	};

	root.addEventListener( 'click', ( event ) => {
		const button =
			event.target instanceof Element
				? event.target.closest( 'button' )
				: null;

		if ( ! ( button instanceof HTMLButtonElement ) ) {
			return;
		}

		if ( button.classList.contains( OPEN ) ) {
			open( button );
		} else if ( button.classList.contains( 'spr-routes-admin__cancel' ) ) {
			const row = button.closest( `.${ FORM_ROW }` );

			if ( row ) {
				close( row, true );
			}
		} else if ( button.classList.contains( 'spr-routes-admin__confirm' ) ) {
			void send( button );
		}
	} );

	// Escape closes the form the keyboard is in (decision Q5).
	root.addEventListener( 'keydown', ( event ) => {
		const row =
			event.key === 'Escape' && event.target instanceof Element
				? event.target.closest( `.${ FORM_ROW }` )
				: null;

		if ( row ) {
			close( row, true );
		}
	} );
}
