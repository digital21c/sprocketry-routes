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
import { readConfig, withThemeOverrides } from '../lib/config.js';
import { createFormatter, fill } from '../lib/format.js';
import { parseGpx } from '../lib/gpx.js';
import { adaptiveBands, computeGradients } from '../lib/gradient.js';
import { buildProfile } from '../lib/profile.js';
import { fetchText, reasonText } from '../lib/reasons.js';
import { chartSummary } from '../lib/summary.js';
import { warningMessages } from '../lib/warnings.js';
import { createChart } from './chart.js';

/** @typedef {import('../lib/config.js').ViewerConfig} ViewerConfig */
/** @typedef {import('../lib/checks.js').Warning} Warning */
/** @typedef {import('./map.js').ViewerMap} ViewerMap */
/** @typedef {import('./map.js').MapOptions} MapOptions */
/** @typedef {import('../lib/zoom.js').Section} Section */

/** Shown if the configuration itself is unreadable, so no translation is available. */
const FALLBACK_UNAVAILABLE = 'This route map is unavailable.';

/**
 * Classes of the chart's focusable parts. The chart is redrawn on every zoom,
 * so the part that had the keyboard focus gets it back afterwards.
 */
const FOCUSABLE_PARTS = [
	'spr-routes-chart__button--zoom-in',
	'spr-routes-chart__button--zoom-out',
	'spr-routes-chart__button--whole',
	'spr-routes-viewer__chart-surface',
];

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

	// The theme may adjust the track through the custom properties the server
	// sets on the map (code review CR-10).
	const style = getComputedStyle( root );

	config = {
		...config,
		settings: withThemeOverrides( config.settings, ( name ) =>
			style.getPropertyValue( name )
		),
	};

	const { settings, strings } = config;

	let track;

	try {
		track = parseGpx( await load( config.file.url ) );
	} catch ( error ) {
		// Explained in the site's language (code review CR-13).
		const reason = reasonText( error, config.strings );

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

	// Zoom changes are announced here, as the chart itself is redrawn (criterion 10).
	const announcer = document.createElement( 'p' );

	announcer.className = 'spr-routes-viewer__announce';
	announcer.setAttribute( 'role', 'status' );
	summary.after( announcer );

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
	 * The stretch of the route shown, or null for the whole route.
	 *
	 * @type {Section|null}
	 */
	let section = null;
	/**
	 * Number formatting in the current units, set by render().
	 *
	 * @type {import('../lib/format.js').Formatter|null}
	 */
	let formatter = null;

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
		formatter = createFormatter( {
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
			section,
			onZoom: zoom,
			clipId: `${ root.id || 'spr-routes-viewer' }-chart-clip`,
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

	/**
	 * Shows a stretch of the route on the chart and map, keeping the keyboard
	 * focus where it was, and announces it.
	 *
	 * @param {Section|null} next Section to show, or null for the whole route.
	 */
	function zoom( next ) {
		const active = root.ownerDocument.activeElement;
		const part =
			active && chartHost?.contains( active )
				? FOCUSABLE_PARTS.find( ( name ) =>
						active.classList.contains( name )
					)
				: undefined;

		section = next;
		render();
		map?.showSection( section );

		if ( part ) {
			/** @type {HTMLElement|null|undefined} */ (
				chartHost?.querySelector( `.${ part }` ) ??
					chartHost?.querySelector( '[role="slider"]' )
			)?.focus();
		}

		const format = /** @type {import('../lib/format.js').Formatter} */ (
			formatter
		);

		announcer.textContent = section
			? fill( strings.zoomShowing ?? '', {
					from: format.distance( section.from ),
					to: format.distance( section.to ),
					total: format.distance( totals.distance ),
				} )
			: ( strings.zoomWhole ?? '' );
	}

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
					// Two-way hover: the track moves the chart, or just the dot without a
					// chart. While zoomed, only the section counts (criterion 7).
					onTrackPosition: ( index ) => {
						const metres = profile.points[ index ]?.distance ?? 0;

						if (
							section &&
							( metres < section.from || metres > section.to )
						) {
							return;
						}

						if ( chart ) {
							chart.setIndex( index );
						} else {
							onPosition( index );
						}
					},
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
				warningMessages( warnings, strings, config.locale )
			)
		);
	}

	root.classList.add( 'spr-routes-viewer--ready' );

	return { status: 'ready', warnings };
}
