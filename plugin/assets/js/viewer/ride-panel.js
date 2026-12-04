/**
 * One ride's statistics, chart, text summary and zoom, linked to a map.
 *
 * A single map's viewer shows one ride panel for its file; a Trip overview
 * map shows one for the ride a reader picks (trip overview design note,
 * Q4). Everything is scoped to the panel's host element, so any number of
 * panels can be on one page.
 *
 * @module viewer/ride-panel
 */

import { createFormatter, fill } from '../lib/format.js';
import { chartSummary } from '../lib/summary.js';
import { createChart } from './chart.js';

/** @typedef {import('../lib/config.js').ViewerSettings} ViewerSettings */
/** @typedef {import('../lib/trip.js').RideAnalysis} RideAnalysis */
/** @typedef {import('../lib/zoom.js').Section} Section */
/** @typedef {import('./map.js').ViewerMap} ViewerMap */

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
 * Distance and elevation units.
 *
 * @typedef {Object} Units
 * @property {'km'|'mi'} distanceUnit  Distance unit.
 * @property {'m'|'ft'}  elevationUnit Elevation unit.
 */

/**
 * Panel options.
 *
 * @typedef {Object} RidePanelOptions
 * @property {HTMLElement}                                                                 host         Element holding the chart host and the statistics cells.
 * @property {string}                                                                      idBase       Prefix for the panel's element ids, unique on the page.
 * @property {{settings: ViewerSettings, strings: Record<string, string>, locale: string}} config       Settings, text and language.
 * @property {string}                                                                      name         The ride's name, for the statistics.
 * @property {RideAnalysis}                                                                ride         The ride's profile, gradients and bands.
 * @property {Units}                                                                       units        The units shown at first.
 * @property {boolean}                                                                     showGradient Whether gradient colours show at first.
 * @property {() => ViewerMap|null}                                                        map          The map showing this ride, once it exists.
 */

/**
 * A ride panel.
 *
 * @typedef {Object} RidePanel
 * @property {() => void}              render        Fills in the statistics, chart and summary.
 * @property {(units: Units) => void}  setUnits      Shows other units.
 * @property {(index: number) => void} trackPosition Two-way hover: the pointer is on the track at a point.
 * @property {() => boolean}           gradientShown Whether gradient colours are shown now.
 * @property {() => void}              destroy       Removes what the panel added.
 */

/**
 * Creates a ride panel. Call render() to draw it.
 *
 * @param {RidePanelOptions} options Panel options.
 * @return {RidePanel} The panel.
 */
export function createRidePanel( options ) {
	const { host, idBase, config, name, ride } = options;
	const { settings, strings } = config;
	const { profile, gradients, bands } = ride;
	const { totals } = profile;
	const notAvailable = strings.notAvailable ?? '—';
	const chartHost = host.querySelector( '.spr-routes-viewer__chart' );
	let units = options.units;
	/** Whether gradient colours are shown; readers switch it with the toggle. */
	let showGradient = options.showGradient;

	// The chart's text summary, read by screen readers with the chart (decision Q7).
	const summary = document.createElement( 'p' );

	summary.className = 'spr-routes-viewer__summary';
	summary.id = `${ idBase }-summary`;
	chartHost?.after( summary );

	// Zoom changes are announced here, as the chart itself is redrawn (criterion 10).
	const announcer = document.createElement( 'p' );

	announcer.className = 'spr-routes-viewer__announce';
	announcer.setAttribute( 'role', 'status' );
	summary.after( announcer );

	/** @type {import('./chart.js').Chart | null} */
	let chart = null;
	let position = -1;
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
		const map = options.map();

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
			name: name || notAvailable,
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

		for ( const cell of host.querySelectorAll( '[data-stat]' ) ) {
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
			clipId: `${ idBase }-chart-clip`,
			strings,
			gradients,
			bands,
			showGradient,
			onGradientToggle: () => {
				showGradient = ! showGradient;
				render();
				options.map()?.setGradient( showGradient );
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
		const active = host.ownerDocument.activeElement;
		const part =
			active && chartHost?.contains( active )
				? FOCUSABLE_PARTS.find( ( focusable ) =>
						active.classList.contains( focusable )
					)
				: undefined;

		section = next;
		render();
		options.map()?.showSection( section );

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

	return {
		render,
		setUnits: ( next ) => {
			units = next;
			render();
		},
		// Two-way hover: the track moves the chart, or just the dot without a
		// chart. While zoomed, only the section counts (criterion 7).
		trackPosition: ( index ) => {
			const metres = profile.points[ index ]?.distance ?? 0;

			if ( section && ( metres < section.from || metres > section.to ) ) {
				return;
			}

			if ( chart ) {
				chart.setIndex( index );
			} else {
				onPosition( index );
			}
		},
		gradientShown: () => showGradient,
		destroy: () => {
			summary.remove();
			announcer.remove();
			chartHost?.replaceChildren();
		},
	};
}
