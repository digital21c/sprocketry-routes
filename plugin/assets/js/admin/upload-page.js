/**
 * The GPX Files admin page: reading the chosen file, the before/after
 * preview, saving, the library's Copy shortcode buttons and the folder
 * protection check (upload release design note, parts A and B).
 *
 * All calculations come from lib/upload-model.js; this module only reads the
 * form, shows results and talks to the server. Everything it inserts is text
 * (textContent), including names from the file and messages from the server.
 *
 * @module admin/upload-page
 */

import {
	createFormatter,
	fill,
	formatBytes,
	formatChange,
	usableLocale,
} from '../lib/format.js';
import { DEFAULT_TRACK_COLOUR, readTileProviders } from '../lib/config.js';
import { decodeGpx } from '../lib/encoding.js';
import { reasonText } from '../lib/reasons.js';
import { warningMessages } from '../lib/warnings.js';
import { toPayload } from '../lib/gpx-write.js';
import {
	fileNameProblem,
	suggestFileName,
	trackNameProblem,
} from '../lib/names.js';
import { evaluateProtection } from '../lib/protection.js';
import { DEFAULT_TOLERANCES, isValidTolerance } from '../lib/reduce.js';
import {
	analyse,
	change,
	readUpload,
	saveBlockers,
} from '../lib/upload-model.js';
import { createChart } from '../viewer/chart.js';

/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/upload-model.js').Analysis} Analysis */
/** @typedef {import('../lib/config.js').TileProvider} TileProvider */
/** @typedef {import('./preview-map.js').PreviewMap} PreviewMap */

/**
 * One category offered on the form.
 *
 * @typedef {Object} AdminCategory
 * @property {string}                                           slug  Slug (names its folder).
 * @property {string}                                           name  Name.
 * @property {Record<string, {size: string, modified: string}>} files Existing files by name.
 */

/**
 * Configuration written by the server (plugin/src/Admin/GpxFilesPage.php).
 *
 * @typedef {Object} AdminConfig
 * @property {string}                                    restUrl    Save endpoint.
 * @property {string}                                    filesUrl   File management endpoint.
 * @property {string}                                    nonce      REST nonce.
 * @property {AdminCategory[]}                           categories Categories.
 * @property {{maxBytes: number, maxPoints: number}}     limits     Upload limits.
 * @property {Record<string, TileProvider>}              tiles      Tile providers.
 * @property {string}                                    tile       Key of the provider for the preview.
 * @property {{lateral: number, elevation: number}}      tolerances Saved reduction defaults.
 * @property {{fileUrl: string|null, folderUrl: string}} probe      URLs for the protection check.
 * @property {string}                                    locale     BCP 47 language tag.
 * @property {Record<string, string>}                    strings    Translated text.
 */

/**
 * Collaborators, injectable for tests.
 *
 * @typedef {Object} PageDependencies
 * @property {(host: HTMLElement, provider: TileProvider) => PreviewMap} createMap Creates the preview map.
 * @property {typeof fetch}                                              fetch     HTTP client.
 * @property {(text: string) => Promise<void>}                           copy      Copies text to the clipboard.
 * @property {() => number}                                              now       Current time in milliseconds.
 */

/** Delay before recalculating after typing, in milliseconds. */
const RECALCULATE_DELAY_MS = 250;

/**
 * Stops with the configuration field that is wrong.
 *
 * @param {string} field Field name.
 * @return {never} Never returns.
 * @throws {Error} Always.
 */
function invalid( field ) {
	throw new Error(
		`The GPX Files page configuration is missing or invalid (${ field }).`
	);
}

/**
 * Whether a value is a plain object.
 *
 * @param {unknown} value Value.
 * @return {value is Record<string, unknown>} True for objects that are not lists.
 */
function isRecord( value ) {
	return (
		typeof value === 'object' && value !== null && ! Array.isArray( value )
	);
}

/**
 * The configuration block's parsed JSON.
 *
 * @param {HTMLElement} root Page root.
 * @return {unknown} Parsed value, or null if the block is missing or not valid JSON.
 */
function rawConfig( root ) {
	const text = root.querySelector( '.spr-routes-admin__config' )?.textContent;

	try {
		return text ? JSON.parse( text ) : null;
	} catch {
		return null;
	}
}

/**
 * Checks the fields file actions need: the files address, the nonce and
 * the translated text.
 *
 * @param {Record<string, unknown>} raw Parsed configuration.
 * @return {{filesUrl: string, nonce: string, strings: Record<string, string>}} Those fields.
 * @throws {Error} If one of them is wrong.
 */
function filesFields( raw ) {
	const { filesUrl, nonce, strings } = raw;

	if (
		typeof filesUrl !== 'string' ||
		! /^(https?:\/\/|\/)/.test( filesUrl )
	) {
		invalid( 'filesUrl' );
	}

	if ( typeof nonce !== 'string' ) {
		invalid( 'nonce' );
	}

	if (
		! isRecord( strings ) ||
		! Object.values( strings ).every(
			( value ) => typeof value === 'string'
		)
	) {
		invalid( 'strings' );
	}

	return {
		filesUrl,
		nonce,
		strings: /** @type {Record<string, string>} */ ( strings ),
	};
}

/**
 * Looks up translated text, showing the key itself if a string is missing,
 * so a gap is visible instead of blank (security review SR-40).
 *
 * @param {Record<string, string>} strings Translated text.
 * @return {(key: string) => string} The lookup.
 */
function textIn( strings ) {
	return ( key ) => strings[ key ] ?? key;
}

/**
 * Reads only what file actions need, so rename, move, delete and restore
 * start even when the upload part can't (security review SR-43).
 *
 * @param {HTMLElement} root Page root.
 * @return {{filesUrl: string, nonce: string, strings: Record<string, string>}} Files address, nonce and translated text.
 * @throws {Error} If the block is missing, not valid JSON, or one of those fields is wrong.
 */
export function readFilesConfig( root ) {
	const raw = rawConfig( root );

	return isRecord( raw ) ? filesFields( raw ) : invalid( 'filesUrl' );
}

/**
 * Reads the configuration block.
 *
 * @param {HTMLElement} root Page root.
 * @return {AdminConfig} Configuration.
 * @throws {Error} If the block is missing or not valid JSON.
 */
export function readAdminConfig( root ) {
	const raw = rawConfig( root );

	if ( ! isRecord( raw ) || ! Array.isArray( raw.categories ) ) {
		return invalid( 'categories' );
	}

	// Every field is re-checked, as the viewer's configuration is (CR-27).
	if (
		typeof raw.restUrl !== 'string' ||
		// WordPress gives its own address, http on a local test site.
		! /^(https?:\/\/|\/)/.test( raw.restUrl )
	) {
		invalid( 'restUrl' );
	}

	filesFields( raw );

	for ( const category of raw.categories ) {
		if (
			! isRecord( category ) ||
			typeof category.slug !== 'string' ||
			typeof category.name !== 'string' ||
			! isRecord( category.files )
		) {
			invalid( 'categories' );
		}
	}

	if (
		! isRecord( raw.limits ) ||
		! Number.isInteger( raw.limits.maxBytes ) ||
		! Number.isInteger( raw.limits.maxPoints ) ||
		Number( raw.limits.maxBytes ) < 1 ||
		Number( raw.limits.maxPoints ) < 1
	) {
		invalid( 'limits' );
	}

	/** @type {Record<string, import('../lib/config.js').TileProvider>} */
	let tiles = {};

	try {
		tiles = readTileProviders( isRecord( raw.tiles ) ? raw.tiles : {} );
	} catch {
		invalid( 'tiles' );
	}

	if ( typeof raw.tile !== 'string' || ! Object.hasOwn( tiles, raw.tile ) ) {
		invalid( 'tile' );
	}

	// Damaged tolerances fall back to the built-in ones (settings release, criterion 8).

	if (
		! isRecord( raw.probe ) ||
		! (
			raw.probe.fileUrl === null || typeof raw.probe.fileUrl === 'string'
		) ||
		typeof raw.probe.folderUrl !== 'string'
	) {
		invalid( 'probe' );
	}

	// A locale the browser can't use would break every number on the page (CR-07).
	raw.locale = usableLocale( String( raw.locale ?? '' ) );
	raw.tiles = tiles;

	return /** @type {AdminConfig} */ ( raw );
}

/**
 * Finds a required element.
 *
 * @template {Element} T
 * @param {HTMLElement}                 root     Page root.
 * @param {string}                      selector CSS selector.
 * @param {new (...args: never[]) => T} type     Expected element type.
 * @return {T} The element.
 * @throws {Error} If it is missing.
 */
function find( root, selector, type ) {
	const found = root.querySelector( selector );

	if ( ! ( found instanceof type ) ) {
		throw new Error( `GPX Files page element missing: ${ selector }` );
	}

	return found;
}

/**
 * Creates an element with text.
 *
 * @param {string} tag         Tag name.
 * @param {string} text        Text content.
 * @param {string} [className] Class.
 * @return {HTMLElement} The element.
 */
function textElement( tag, text, className ) {
	const created = document.createElement( tag );

	created.textContent = text;

	if ( className ) {
		created.className = className;
	}

	return created;
}

/**
 * Starts the GPX Files page.
 *
 * @param {HTMLElement}      root         Page root (.spr-routes-admin).
 * @param {PageDependencies} dependencies Collaborators.
 * @return {{ready: Promise<void>}} Resolves when the protection check has finished.
 * @throws {Error} If an element the page needs is missing.
 */
export function initUploadPage( root, dependencies ) {
	const config = readAdminConfig( root );
	// The saved defaults were checked by the server; a damaged page falls back to the built-in ones.
	const startTolerances =
		isValidTolerance( config.tolerances?.lateral ) &&
		isValidTolerance( config.tolerances?.elevation )
			? config.tolerances
			: DEFAULT_TOLERANCES;
	const { strings, locale } = config;
	const text = textIn( strings );
	const formatter = createFormatter( {
		locale,
		distanceUnit: 'km',
		elevationUnit: 'm',
		durationText: text( 'duration' ),
		notAvailable: text( 'notAvailable' ),
	} );

	const fileInput = find( root, '#spr-routes-file', HTMLInputElement );
	const problem = find( root, '.spr-routes-admin__problem', HTMLElement );
	const options = find( root, '.spr-routes-admin__options', HTMLElement );
	const preview = find( root, '.spr-routes-admin__preview', HTMLElement );
	const category = find( root, '#spr-routes-category', HTMLSelectElement );
	const fileName = find( root, '#spr-routes-file-name', HTMLInputElement );
	const trackName = find( root, '#spr-routes-track-name', HTMLInputElement );
	const lateral = find( root, '#spr-routes-lateral', HTMLInputElement );
	const elevation = find( root, '#spr-routes-elevation', HTMLInputElement );
	const removeTimes = find(
		root,
		'#spr-routes-remove-times',
		HTMLInputElement
	);
	const noTimesNote = find(
		root,
		'.spr-routes-admin__no-times',
		HTMLElement
	);
	const fileNameMessage = find(
		root,
		'#spr-routes-file-name-problem',
		HTMLElement
	);
	const trackNameMessage = find(
		root,
		'#spr-routes-track-name-problem',
		HTMLElement
	);
	const toleranceMessage = find(
		root,
		'.spr-routes-admin__tolerance-problem',
		HTMLElement
	);
	const comparison = find(
		root,
		'.spr-routes-admin__comparison tbody',
		HTMLElement
	);
	const checks = find( root, '.spr-routes-admin__checks', HTMLElement );
	const warningsBox = find(
		root,
		'.spr-routes-admin__warnings',
		HTMLElement
	);
	const replaceRow = find( root, '.spr-routes-admin__replace', HTMLElement );
	const replace = find( root, '#spr-routes-replace', HTMLInputElement );
	const replaceLabel = find(
		root,
		'label[for="spr-routes-replace"]',
		HTMLLabelElement
	);
	const save = find( root, '.spr-routes-admin__save', HTMLButtonElement );
	const result = find( root, '.spr-routes-admin__result', HTMLElement );
	const chartHost = find( root, '.spr-routes-admin__chart', HTMLElement );
	const mapHost = find( root, '.spr-routes-admin__map', HTMLElement );

	for ( const item of config.categories ) {
		const option = textElement( 'option', item.name );
		option.setAttribute( 'value', item.slug );
		category.append( option );
	}

	/** @type {PreviewMap | null} */
	let map = null;
	/** @type {Track | null} */
	let track = null;
	let bytes = 0;
	/** @type {Analysis | null} */
	let analysis = null;
	/** @type {Set<string>} */
	let acknowledged = new Set();
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let timer;

	/**
	 * Shows or clears a field message.
	 *
	 * @param {HTMLElement}        target  Message element.
	 * @param {string|null}        message Message, or null to clear.
	 * @param {HTMLInputElement[]} fields  Fields the message is about.
	 */
	const fieldMessage = ( target, message, fields ) => {
		target.textContent = message ?? '';

		for ( const field of fields ) {
			field.setAttribute( 'aria-invalid', String( message !== null ) );
		}
	};

	/**
	 * The form's current options.
	 *
	 * @return {import('../lib/upload-model.js').UploadOptions} Options.
	 */
	const currentOptions = () => {
		const existing =
			config.categories.find( ( item ) => item.slug === category.value )
				?.files ?? {};

		return {
			fileName: fileName.value,
			trackName: trackName.value,
			tolerances: {
				lateral: Number( lateral.value ),
				elevation: Number( elevation.value ),
			},
			exists: Object.hasOwn( existing, fileName.value ),
			replaceConfirmed: replace.checked,
			acknowledged,
		};
	};

	/** Updates the field messages, the replace confirmation and the save button. */
	const refreshState = () => {
		const current = currentOptions();
		const nameProblem = fileNameProblem( current.fileName );
		const trackProblem = trackNameProblem( current.trackName );
		/** @type {Record<string, string>} */
		const fileNameKeys = {
			empty: 'fileNameEmpty',
			'too-long': 'fileNameTooLong',
			'too-many-bytes': 'fileNameBytes',
			extension: 'fileNameExtension',
			characters: 'fileNameCharacters',
			script: 'fileNameScript',
		};

		fieldMessage(
			fileNameMessage,
			nameProblem
				? text( fileNameKeys[ nameProblem ] ?? nameProblem )
				: null,
			[ fileName ]
		);
		fieldMessage(
			trackNameMessage,
			trackProblem
				? text(
						trackProblem === 'too-long'
							? 'trackNameTooLong'
							: 'trackNameCharacters'
					)
				: null,
			[ trackName ]
		);

		const files = config.categories.find(
			( item ) => item.slug === category.value
		)?.files;
		// Own entries only: a name such as "__proto__" is not a file (CR-27).
		const existing =
			files && Object.hasOwn( files, fileName.value )
				? files[ fileName.value ]
				: undefined;

		replaceRow.hidden = ! existing;

		if ( existing ) {
			replaceLabel.textContent = fill( text( 'replace' ), {
				size: existing.size,
				date: existing.modified,
			} );
		} else {
			replace.checked = false;
		}

		save.disabled =
			analysis === null ||
			saveBlockers( analysis, currentOptions() ).length > 0;
	};

	/**
	 * Elevation gain and loss, joined as translated (SR-45).
	 *
	 * @param {{gain: number, loss: number}} figures Gain and loss in metres.
	 * @return {string} E.g. "120 m / 95 m".
	 */
	const gainLoss = ( figures ) =>
		fill( strings.gainLoss ?? '{gain} / {loss}', {
			gain: formatter.elevation( figures.gain ),
			loss: formatter.elevation( figures.loss ),
		} );

	/** Shows the comparison table, checks and warnings for the current analysis. */
	const showAnalysis = () => {
		if ( ! analysis || ! track ) {
			return;
		}

		const { before, after, verification } = analysis;
		const decimal = new Intl.NumberFormat( locale, {
			maximumFractionDigits: 0,
		} );
		/** @type {Array<[string, string, string, string]>} */
		const rows = [
			[
				'rowPoints',
				decimal.format( before.points ),
				decimal.format( after.points ),
				formatChange( change( before.points, after.points ), locale ),
			],
			[
				'rowSize',
				formatBytes( before.bytes, locale ),
				formatBytes( after.bytes, locale ),
				formatChange( change( before.bytes, after.bytes ), locale ),
			],
			[
				'rowDistance',
				formatter.distance( before.distance ),
				formatter.distance( after.distance ),
				formatChange(
					change( before.distance, after.distance ),
					locale
				),
			],
			[
				'rowGainLoss',
				gainLoss( before ),
				gainLoss( after ),
				formatChange( change( before.gain, after.gain ), locale ),
			],
			[
				'rowDuration',
				formatter.duration( before.duration ),
				formatter.duration( after.duration ),
				analysis.removeTimes && analysis.hasTimes
					? text( 'durationRemoved' )
					: text( 'notAvailable' ),
			],
		];

		comparison.replaceChildren(
			...rows.map( ( [ key, ...cells ] ) => {
				const row = document.createElement( 'tr' );
				const heading = textElement( 'th', text( key ) );

				heading.setAttribute( 'scope', 'row' );
				row.append(
					heading,
					...cells.map( ( cell ) => textElement( 'td', cell ) )
				);

				return row;
			} )
		);

		noTimesNote.hidden = analysis.hasTimes;

		checks.replaceChildren(
			...[
				[ 'checkEndpoints', verification.endpointsKept ],
				[ 'checkTolerance', verification.withinTolerance ],
				[ 'checkNotLarger', verification.notLarger ],
			].map( ( [ key, passed ] ) =>
				textElement(
					'li',
					fill( text( 'checkResult' ), {
						check: text( String( key ) ),
						result: text( passed ? 'passed' : 'failed' ),
					} ),
					passed
						? 'spr-routes-admin__check--passed'
						: 'spr-routes-admin__check--failed'
				)
			)
		);

		// Keep acknowledgements only for warnings that still apply.
		acknowledged = new Set(
			analysis.warnings
				.map( ( w ) => w.id )
				.filter( ( id ) => acknowledged.has( id ) )
		);
		warningsBox.replaceChildren();

		if ( analysis.warnings.length > 0 ) {
			const list = document.createElement( 'ul' );

			for ( const warning of analysis.warnings ) {
				const item = document.createElement( 'li' );
				const box = document.createElement( 'input' );
				const label = document.createElement( 'label' );
				const data = warning.data;
				// The same wording as maps and the shortcode check page (CR-29).
				const message = data
					? ( warningMessages(
							[ data ],
							config.strings,
							locale
						)[ 0 ] ?? '' )
					: fill(
							text(
								warning.type === 'distanceChange'
									? 'warnDistanceChange'
									: 'warnGainChange'
							),
							{
								change: formatChange(
									warning.change ?? 0,
									locale
								),
							}
						);

				box.type = 'checkbox';
				box.id = `spr-routes-warning-${ warning.id }`;
				box.checked = acknowledged.has( warning.id );
				box.addEventListener( 'change', () => {
					if ( box.checked ) {
						acknowledged.add( warning.id );
					} else {
						acknowledged.delete( warning.id );
					}

					refreshState();
				} );
				label.htmlFor = box.id;
				label.textContent = fill( text( 'acknowledgeLine' ), {
					warning: message,
					acknowledge: text( 'acknowledge' ),
				} );
				item.append( box, label );
				list.append( item );
			}

			warningsBox.append(
				textElement( 'h4', text( 'warningsHeading' ) ),
				list
			);
		}

		// The map must be visible before Leaflet measures it.
		preview.hidden = false;

		map ??= dependencies.createMap(
			mapHost,
			/** @type {TileProvider} */ ( config.tiles[ config.tile ] )
		);
		map.show( track, analysis.reduced );

		if ( analysis.originalProfile.totals.hasElevation ) {
			createChart( chartHost, {
				profile: analysis.reducedProfile,
				background: analysis.originalProfile,
				settings: {
					color: DEFAULT_TRACK_COLOUR,
					width: 4,
					mapHeight: 300,
					tiles: config.tile,
					distanceUnit: 'km',
					elevationUnit: 'm',
					minElevationSpan: 10,
					markers: 'dots',
					scroll: 'modifier',
					// The preview keeps its plain line (viewer polish, section 5).
					gradient: false,
					gradientTrack: false,
					distanceMarkers: false,
					arrows: false,
					unitSwitch: false,
					chart: true,
					stats: false,
					download: false,
				},
				formatter,
				strings,
				onPosition: () => {},
			} );
		} else {
			chartHost.replaceChildren(
				textElement( 'p', text( 'noElevation' ) )
			);
		}

		preview.hidden = false;
	};

	/** Recalculates the preview from the current file and options. */
	const recalculate = () => {
		if ( ! track ) {
			return;
		}

		const current = currentOptions();
		const tolerancesValid =
			isValidTolerance( current.tolerances.lateral ) &&
			isValidTolerance( current.tolerances.elevation );

		fieldMessage(
			toleranceMessage,
			tolerancesValid ? null : text( 'toleranceRange' ),
			[ lateral, elevation ]
		);

		if ( tolerancesValid ) {
			analysis = analyse(
				track,
				bytes,
				current.tolerances,
				current.trackName,
				dependencies.now(),
				removeTimes.checked
			);
			showAnalysis();
		}

		refreshState();
	};

	/** Recalculates shortly after the user stops typing. */
	const recalculateSoon = () => {
		clearTimeout( timer );
		timer = setTimeout( () => {
			timer = undefined;
			recalculate();
		}, RECALCULATE_DELAY_MS );
	};

	fileInput.addEventListener( 'change', async () => {
		const file = fileInput.files?.[ 0 ];

		track = null;
		analysis = null;
		options.hidden = true;
		preview.hidden = true;
		result.textContent = '';

		if ( ! file ) {
			return;
		}

		problem.hidden = false;
		problem.textContent = text( 'reading' );

		// The size is checked before anything is read, so a huge file chosen
		// by mistake is never loaded (code review CR-24).
		const tooLarge = fill( text( 'tooLarge' ), {
			limit: Math.round( config.limits.maxBytes / 1048576 ),
		} );

		if ( file.size > config.limits.maxBytes ) {
			problem.textContent = tooLarge;
			return;
		}

		/** @type {Uint8Array} */
		let data;

		try {
			data = new Uint8Array( await file.arrayBuffer() );
		} catch {
			problem.textContent = text( 'readFailed' );
			return;
		}

		// Read in the encoding the file declares (code review CR-05).
		const decoded = decodeGpx( data );

		if ( 'problem' in decoded ) {
			problem.textContent = fill(
				text(
					decoded.problem.code === 'unknown-encoding'
						? 'encodingUnknown'
						: 'encodingInvalid'
				),
				{ encoding: decoded.problem.encoding }
			);
			return;
		}

		const read = readUpload( decoded.text, file.size, config.limits );

		if ( 'problem' in read ) {
			/** @type {Record<string, string>} */
			const messages = {
				'too-large': tooLarge,
				'too-many-points': fill( text( 'tooManyPoints' ), {
					limit: new Intl.NumberFormat( locale ).format(
						config.limits.maxPoints
					),
				} ),
				'zero-distance': text( 'zeroDistance' ),
			};

			problem.textContent =
				messages[ read.problem.code ] ??
				fill( text( 'unreadable' ), {
					reason: read.problem.error
						? reasonText( read.problem.error, config.strings )
						: read.problem.detail,
				} );
			return;
		}

		problem.hidden = true;
		problem.textContent = '';
		track = read.track;
		bytes = file.size;
		acknowledged = new Set();
		fileName.value = suggestFileName( file.name );
		trackName.value = track.name;
		lateral.value = String( startTolerances.lateral );
		elevation.value = String( startTolerances.elevation );
		// Ticked for every new file (decision Q1): times are published only by choice.
		removeTimes.checked = true;
		options.hidden = false;
		recalculate();
	} );

	for ( const field of [ lateral, elevation, trackName ] ) {
		field.addEventListener( 'input', recalculateSoon );
	}

	removeTimes.addEventListener( 'change', recalculate );

	for ( const field of [ fileName, category, replace ] ) {
		field.addEventListener(
			field === fileName ? 'input' : 'change',
			refreshState
		);
	}

	save.addEventListener( 'click', async () => {
		// Finish a recalculation still waiting for typing to stop, so what is
		// saved always matches the fields and the preview (code review CR-25).
		if ( timer !== undefined ) {
			clearTimeout( timer );
			timer = undefined;
			recalculate();
		}

		if ( ! analysis || save.disabled ) {
			return;
		}

		const current = currentOptions();
		const chosen = category.value;

		save.disabled = true;
		result.textContent = text( 'saving' );

		/** @type {Response | null} */
		let response = null;

		try {
			response = await dependencies.fetch( config.restUrl, {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': config.nonce,
				},
				body: JSON.stringify( {
					category: chosen,
					fileName: current.fileName,
					trackName: current.trackName,
					replace: current.exists && current.replaceConfirmed,
					// The choice the saved track was built with, so the two always agree.
					removeTimestamps: analysis.removeTimes,
					...toPayload( analysis.reduced ),
				} ),
			} );
		} catch {
			response = null;
		}

		/** @type {Record<string, unknown>} */
		const body = response
			? await response.json().catch( () => ( {} ) )
			: {};

		if ( response?.status === 201 && typeof body.shortcode === 'string' ) {
			const shortcode = textElement( 'code', body.shortcode );
			const copy = textElement(
				'button',
				text( 'copy' ),
				'button spr-routes-admin__copy'
			);

			copy.setAttribute( 'type', 'button' );
			// Described by the shortcode it copies; the name stays the visible text (CR-35).
			shortcode.id = 'spr-routes-saved-shortcode';
			copy.setAttribute( 'aria-describedby', shortcode.id );
			copy.dataset.shortcode = body.shortcode;
			result.replaceChildren(
				textElement(
					'p',
					fill( text( 'saved' ), {
						file: String( body.fileName ),
						size: formatBytes( Number( body.bytes ), locale ),
						points: new Intl.NumberFormat( locale ).format(
							Number( body.points )
						),
					} )
				),
				shortcode,
				' ',
				copy
			);

			// A second save of the same name now needs the replace confirmation.
			const saved = config.categories.find(
				( item ) => item.slug === chosen
			);

			if ( saved ) {
				saved.files[ current.fileName ] = {
					size: formatBytes( Number( body.bytes ), locale ),
					modified: new Date( dependencies.now() ).toLocaleString(
						locale
					),
				};
			}

			replace.checked = false;
		} else {
			result.textContent =
				typeof body.message === 'string'
					? body.message
					: text( 'saveFailed' );

			// Someone saved this name meanwhile: offer the replace
			// confirmation, as for a file listed when the page opened (CR-26).
			const target = config.categories.find(
				( item ) => item.slug === chosen
			);

			if (
				response?.status === 409 &&
				body.code === 'exists' &&
				typeof body.size === 'string' &&
				typeof body.modified === 'string' &&
				target
			) {
				target.files[ current.fileName ] = {
					size: body.size,
					modified: body.modified,
				};
			}
		}

		refreshState();
	} );

	// Copy shortcode buttons, in the library and after saving.
	root.addEventListener( 'click', async ( event ) => {
		const button =
			event.target instanceof HTMLElement
				? event.target.closest( '.spr-routes-admin__copy' )
				: null;

		if ( button instanceof HTMLButtonElement && button.dataset.shortcode ) {
			// The outcome is announced, and a failure (no clipboard over plain
			// http, or permission refused) is said, not hidden (CR-35).
			button.setAttribute( 'aria-live', 'polite' );

			try {
				await dependencies.copy( button.dataset.shortcode );
				button.textContent = text( 'copied' );
			} catch {
				button.textContent = text( 'copyFailed' );
			}
		}
	} );

	return { ready: checkProtection( root, config, dependencies.fetch ) };
}

/**
 * Checks the GPX folder protection from the browser and shows the result.
 *
 * @param {HTMLElement}  root   Page root.
 * @param {AdminConfig}  config Configuration.
 * @param {typeof fetch} client HTTP client.
 * @return {Promise<void>} Resolves when the result is shown.
 * @throws {Error} If the status element is missing.
 */
async function checkProtection( root, config, client ) {
	const target = find( root, '.spr-routes-admin__protection', HTMLElement );
	const text = textIn( config.strings );

	/**
	 * Fetches a URL, treating network failure as no response.
	 *
	 * @param {string} url URL.
	 * @return {Promise<Response|null>} Response, or null.
	 */
	const probe = async ( url ) => {
		try {
			return await client( url, {
				cache: 'no-store',
				credentials: 'omit',
			} );
		} catch {
			return null;
		}
	};

	const file = config.probe.fileUrl
		? await probe( config.probe.fileUrl )
		: null;
	const folder = await probe( config.probe.folderUrl );
	const status = evaluateProtection( {
		file: config.probe.fileUrl
			? ( file ?? { status: 0, headers: new Headers() } )
			: null,
		folder,
	} );
	/** @type {Record<string, string>} */
	const missingKeys = {
		download: 'missingDownload',
		type: 'missingType',
		nosniff: 'missingNosniff',
		listing: 'missingListing',
	};

	target.dataset.state = status.state;
	target.textContent =
		status.state === 'not-protected'
			? fill( text( 'notProtected' ), {
					missing: status.missing
						.map( ( key ) => text( missingKeys[ key ] ?? key ) )
						.join( '; ' ),
				} )
			: text(
					{
						protected: 'protected',
						unchecked: 'unchecked',
						broken: 'broken',
					}[ status.state ]
				);
}
