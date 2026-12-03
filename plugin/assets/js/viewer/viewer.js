/**
 * One viewer: reads its configuration, loads and checks the GPX file, fills in
 * the statistics, draws the chart and map, and links the chart to the map.
 *
 * Every viewer is self-contained: all DOM look-ups are scoped to its own root
 * element and nothing is shared between viewers, so any number can appear on
 * one page (single-map viewer design note, section 1).
 *
 * @module viewer/viewer
 */

import { checkRoute } from '../lib/checks.js';
import { readConfig } from '../lib/config.js';
import { createFormatter, fill } from '../lib/format.js';
import { GpxError, parseGpx } from '../lib/gpx.js';
import { adaptiveBands, computeGradients } from '../lib/gradient.js';
import { buildProfile } from '../lib/profile.js';
import { chartSummary } from '../lib/summary.js';
import { warningMessages } from '../lib/warnings.js';
import { createChart } from './chart.js';

/** @typedef {import('../lib/config.js').ViewerConfig} ViewerConfig */
/** @typedef {import('../lib/checks.js').Warning} Warning */
/** @typedef {import('./map.js').ViewerMap} ViewerMap */
/** @typedef {import('./map.js').MapOptions} MapOptions */

/** Shown if the configuration itself is unreadable, so no translation is available. */
const FALLBACK_UNAVAILABLE = 'This route map is unavailable.';

/**
 * Collaborators, injectable for tests.
 *
 * @typedef {Object} ViewerDependencies
 * @property {(host: HTMLElement, root: HTMLElement, options: MapOptions) => ViewerMap} createMap   Creates the map.
 * @property {(url: string) => Promise<string>}                                         [fetchText] Loads the GPX file.
 * @property {() => number}                                                             [now]       Current time in ms.
 */

/**
 * Result of initialising a viewer.
 *
 * @typedef {Object} ViewerState
 * @property {'ready'|'failed'} status   Whether the viewer is working.
 * @property {Warning[]}        warnings Data warnings found in the file.
 */

/**
 * Loads a file as text from the same site.
 *
 * @param {string} url File URL.
 * @return {Promise<string>} File contents.
 * @throws {Error} If the request fails.
 */
async function fetchText( url ) {
	const response = await fetch( url, { credentials: 'same-origin' } );

	if ( ! response.ok ) {
		throw new Error(
			`the file could not be downloaded (HTTP ${ response.status })`
		);
	}

	return response.text();
}

/**
 * Builds the editors-only notice block.
 *
 * @param {string}   title    Heading.
 * @param {string[]} messages Plain-text messages.
 * @return {HTMLElement} The notice.
 */
function noticeElement( title, messages ) {
	const notice = document.createElement( 'div' );
	const heading = document.createElement( 'p' );
	const list = document.createElement( 'ul' );

	notice.className = 'spr-routes-notice';
	notice.setAttribute( 'role', 'note' );
	heading.className = 'spr-routes-notice__title';
	heading.textContent = title;
	list.className = 'spr-routes-notice__list';

	for ( const message of messages ) {
		const item = document.createElement( 'li' );
		item.textContent = message;
		list.append( item );
	}

	notice.append( heading, list );

	return notice;
}

/**
 * Replaces the viewer's interactive parts with the "unavailable" message.
 *
 * @param {HTMLElement}         root   Viewer root.
 * @param {ViewerConfig | null} config Configuration, if it could be read.
 * @param {string}              reason Technical reason, for editors.
 */
function showFailure( root, config, reason ) {
	const strings = config?.strings ?? {};
	const message = document.createElement( 'p' );

	message.className = 'spr-routes-viewer__message';
	message.textContent = strings.unavailable ?? FALLBACK_UNAVAILABLE;

	root.classList.add( 'spr-routes-viewer--failed' );
	root.querySelector( '.spr-routes-viewer__map' )?.replaceChildren( message );
	root.querySelector( '.spr-routes-viewer__chart' )?.remove();
	root.querySelector( '.spr-routes-viewer__stats' )?.remove();

	if ( config?.isEditor ) {
		root.prepend(
			noticeElement( strings.editorsOnly ?? '', [
				fill( strings.invalidFile ?? '{reason}', { reason } ),
			] )
		);
	}
}

/**
 * Initialises one viewer.
 *
 * @param {HTMLElement}        root         The viewer's root element.
 * @param {ViewerDependencies} dependencies Collaborators.
 * @return {Promise<ViewerState>} Whether the viewer is working, and any data warnings.
 */
export async function initViewer( root, dependencies ) {
	const load = dependencies.fetchText ?? fetchText;
	const now = dependencies.now ?? Date.now;

	root.classList.add( 'spr-routes-viewer--js' );

	/** @type {ViewerConfig | null} */
	let config = null;

	try {
		config = readConfig(
			root.querySelector( '.spr-routes-viewer__config' )?.textContent ??
				''
		);
	} catch ( error ) {
		showFailure(
			root,
			null,
			error instanceof Error ? error.message : String( error )
		);
		return { status: 'failed', warnings: [] };
	}

	const { settings, strings } = config;

	root.style.setProperty( '--spr-routes-track-color', settings.color );

	let track;

	try {
		track = parseGpx( await load( config.file.url ) );
	} catch ( error ) {
		const reason =
			error instanceof GpxError || error instanceof Error
				? error.message
				: String( error );

		showFailure( root, config, reason );
		return { status: 'failed', warnings: [] };
	}

	const profile = buildProfile( track );
	const { totals } = profile;
	const warnings = checkRoute( profile.points, track.emptySegments, now() );
	const notAvailable = strings.notAvailable ?? '—';
	const gradients = totals.hasElevation
		? computeGradients( profile.points )
		: null;
	// The bands are fitted to this ride (product manager, 2026-12-03).
	const bands = gradients ? adaptiveBands( gradients.sections ) : null;
	/** Whether gradient colours are shown; readers switch it with the toggle. */
	let showGradient = settings.gradient;
	const chartHost = root.querySelector( '.spr-routes-viewer__chart' );
	const mapHost = root.querySelector( '.spr-routes-viewer__map' );

	// The chart's text summary, read by screen readers with the chart (decision Q7).
	const summary = document.createElement( 'p' );

	summary.className = 'spr-routes-viewer__summary';
	summary.id = `${ root.id || 'spr-routes-viewer' }-summary`;
	chartHost?.after( summary );

	/** The units this map shows now; the units button switches them (decision Q5). */
	let units = {
		distanceUnit: settings.distanceUnit,
		elevationUnit: settings.elevationUnit,
	};
	/** @type {import('./chart.js').Chart | null} */
	let chart = null;
	let position = -1;
	/** @type {ViewerMap | null} */
	let map = null;

	/**
	 * Moves the map's dot to a point and remembers it for redrawing.
	 *
	 * @param {number} index Point index.
	 */
	const onPosition = ( index ) => {
		const point = profile.points[ index ];

		position = index;

		if ( point && map ) {
			map.showPosition( point );
		}
	};

	/** Fills in the statistics, chart and summary in the current units. */
	const render = () => {
		const formatter = createFormatter( {
			locale: config.locale,
			distanceUnit: units.distanceUnit,
			elevationUnit: units.elevationUnit,
			durationText: strings.duration ?? '{hours} h {minutes} min',
			notAvailable,
		} );

		// Statistics.
		/** @type {Record<string, string>} */
		const figures = {
			name: track.name || notAvailable,
			distance: formatter.distance( totals.distance ),
			'min-elevation': formatter.elevation( totals.minElevation ),
			'max-elevation': formatter.elevation( totals.maxElevation ),
			gain: totals.hasElevation
				? formatter.elevation( totals.gain )
				: notAvailable,
			loss: totals.hasElevation
				? formatter.elevation( totals.loss )
				: notAvailable,
			duration: formatter.duration( totals.duration ),
		};

		for ( const cell of root.querySelectorAll( '[data-stat]' ) ) {
			const key = cell.getAttribute( 'data-stat' ) ?? '';

			if ( Object.hasOwn( figures, key ) ) {
				cell.textContent = figures[ key ] ?? notAvailable;
			}
		}

		summary.textContent = chartSummary(
			profile,
			gradients ?? { sections: [], perPoint: [] },
			formatter,
			strings
		);

		// Chart, linked to the map's position dot.
		if ( ! ( chartHost instanceof HTMLElement ) ) {
			return;
		}

		if ( ! totals.hasElevation ) {
			const message = document.createElement( 'p' );

			message.className = 'spr-routes-viewer__message';
			message.textContent = strings.noElevation ?? '';
			chartHost.replaceChildren( message );
			return;
		}

		chart = createChart( chartHost, {
			profile,
			settings: { ...settings, ...units },
			formatter,
			strings,
			gradients,
			bands,
			showGradient,
			onGradientToggle: () => {
				showGradient = ! showGradient;
				render();
				map?.setGradient( showGradient );
				// Keep the keyboard focus on the toggle, which was redrawn.
				/** @type {HTMLElement|null} */ (
					chartHost.querySelector( '.spr-routes-chart__toggle' )
				)?.focus();
			},
			summaryId: summary.id,
			onPosition,
		} );

		// Keep the position the reader had before the units changed.
		if ( position >= 0 ) {
			chart.setIndex( position );
		}
	};

	render();

	// Map.
	map =
		mapHost instanceof HTMLElement
			? dependencies.createMap( mapHost, root, {
					track,
					config,
					profile,
					gradients,
					bands,
					showGradient,
					// Two-way hover: the track moves the chart, or just the dot without a chart.
					onTrackPosition: ( index ) =>
						chart ? chart.setIndex( index ) : onPosition( index ),
					onUnitsToggle: () => {
						const imperial = units.distanceUnit === 'km';

						units = {
							distanceUnit: imperial ? 'mi' : 'km',
							elevationUnit: imperial ? 'ft' : 'm',
						};
						render();
						map?.setUnits( units.distanceUnit );
					},
				} )
			: null;

	// Data warnings, for editors only.
	if ( config.isEditor && warnings.length > 0 ) {
		root.prepend(
			noticeElement(
				strings.editorsOnly ?? '',
				warningMessages( warnings, strings )
			)
		);
	}

	root.classList.add( 'spr-routes-viewer--ready' );

	return { status: 'ready', warnings };
}
