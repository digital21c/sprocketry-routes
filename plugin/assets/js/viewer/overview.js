/**
 * One Trip overview map: loads every ride of a trip, fills in the list and
 * the trip's totals, and shows a picked ride's chart and statistics
 * (trip overview design note).
 *
 * Like a viewer, an overview is self-contained: every look-up is scoped to
 * its own root element and nothing is shared, so it works beside any number
 * of viewers and overviews on one page.
 *
 * @module viewer/overview
 */

import { readOverviewConfig } from '../lib/config.js';
import { createFormatter, fill } from '../lib/format.js';
import { parseGpx } from '../lib/gpx.js';
import { buildProfile } from '../lib/profile.js';
import { fetchText, mapLimited, reasonText } from '../lib/reasons.js';
import { analyseRide, sharedTrack, tripTotals } from '../lib/trip.js';
import { createRidePanel } from './ride-panel.js';
import { noticeElement, toggledUnits, unavailableMessage } from './viewer.js';

/** @typedef {import('../lib/config.js').OverviewConfig} OverviewConfig */
/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/profile.js').Profile} Profile */
/** @typedef {import('../lib/trip.js').RideAnalysis} RideAnalysis */
/** @typedef {import('./map.js').OverviewMap} OverviewMap */
/** @typedef {import('./map.js').OverviewMapOptions} OverviewMapOptions */
/** @typedef {import('./ride-panel.js').RidePanel} RidePanel */
/** @typedef {import('./ride-panel.js').Units} Units */

/** Shown if the configuration itself is unreadable, so no translation is available. */

/**
 * Collaborators, injectable for tests.
 *
 * @typedef {Object} OverviewDependencies
 * @property {(host: HTMLElement, root: HTMLElement, options: OverviewMapOptions) => OverviewMap} createMap   Creates the map.
 * @property {(url: string) => Promise<string>}                                                   [fetchText] Loads a GPX file.
 * @property {Record<string, string>}                                                             [strings]   The page's shared strings (SR-31).
 */

/**
 * One ride, as loaded.
 *
 * @typedef {Object} LoadedRide
 * @property {Track}             track    Parsed track.
 * @property {Profile}           profile  Points with distances, and totals.
 * @property {RideAnalysis|null} analysis Profile, gradients and bands, worked out when the ride is first picked (SR-36).
 */

/**
 * Result of initialising an overview.
 *
 * @typedef {Object} OverviewState
 * @property {'ready'|'failed'} status Whether the overview is working.
 * @property {number}           rides  Rides that could be read.
 */

/**
 * Shows the "unavailable" message in place of the map, list and panel.
 *
 * @param {HTMLElement}            root    Overview root.
 * @param {Record<string, string>} strings Translated text, if the configuration could be read.
 */
function showFailure( root, strings ) {
	root.classList.add( 'spr-routes-viewer--failed' );
	root.querySelector( '.spr-routes-overview__layout' )?.replaceWith(
		unavailableMessage( strings )
	);
	root.querySelector( '.spr-routes-overview__picked' )?.remove();
}

/**
 * Initialises one Trip overview map.
 *
 * @param {HTMLElement}          root         The overview's root element.
 * @param {OverviewDependencies} dependencies Collaborators.
 * @return {Promise<OverviewState>} Whether the overview is working.
 */
export async function initOverview( root, dependencies ) {
	const load = dependencies.fetchText ?? fetchText;

	root.classList.add( 'spr-routes-viewer--js' );

	/** @type {OverviewConfig} */
	let config;

	try {
		config = readOverviewConfig(
			root.querySelector( '.spr-routes-viewer__config' )?.textContent ??
				'',
			dependencies.strings
		);
	} catch {
		showFailure( root, {} );
		return { status: 'failed', rides: 0 };
	}

	const { settings, strings } = config;
	const notAvailable = strings.notAvailable ?? '—';

	// A few rides load at a time (SR-29); one that fails doesn't stop the others.
	/** @type {Array<LoadedRide|{reason: string}>} */
	const outcomes = await mapLimited( config.rides, async ( { url } ) => {
		try {
			const parsed = parseGpx( await load( url ) );
			const profile = buildProfile( parsed );

			// Each point is kept once, in the profile (SR-30).
			return {
				track: sharedTrack( parsed, profile ),
				profile,
				analysis: null,
			};
		} catch ( error ) {
			return { reason: reasonText( error, strings ) };
		}
	} );
	/** @type {Array<LoadedRide|null>} */
	const rides = outcomes.map( ( outcome ) =>
		'track' in outcome ? outcome : null
	);
	const none = rides.every( ( ride ) => ride === null );

	if ( none ) {
		showFailure( root, strings );
	}

	// Files that can't be read, for editors only (design note, section 2).
	const problems = outcomes.flatMap( ( outcome, index ) =>
		'reason' in outcome
			? [
					fill( strings.rideInvalidFile ?? '{name}: {reason}', {
						name: config.rides[ index ]?.title ?? '',
						reason: outcome.reason,
					} ),
				]
			: []
	);

	if ( config.isEditor && problems.length > 0 ) {
		root.prepend( noticeElement( strings.editorsOnly ?? '', problems ) );
	}

	if ( none ) {
		return { status: 'failed', rides: 0 };
	}

	const profiles = rides.map( ( ride ) => ride?.profile ?? null );

	const mapHost = root.querySelector( '.spr-routes-viewer__map' );
	const list = root.querySelector( '.spr-routes-overview__list' );
	const pickedHost = /** @type {HTMLElement|null} */ (
		root.querySelector( '.spr-routes-overview__picked' )
	);
	const title = pickedHost?.querySelector( '.spr-routes-viewer__title' );
	const rows = [ ...root.querySelectorAll( '.spr-routes-overview__ride' ) ];
	/** @type {Units} */
	let units = {
		distanceUnit: settings.distanceUnit,
		elevationUnit: settings.elevationUnit,
	};
	let showGradient = settings.gradient;
	let pickedIndex = -1;
	/** @type {RidePanel|null} */
	let panel = null;
	/** @type {import('./map.js').ViewerMap|null} */
	let rideMap = null;
	/** @type {OverviewMap|null} */
	let map = null;

	// Above the list: the trip's totals and the way back to every ride.
	const totals = document.createElement( 'p' );
	const allRides = document.createElement( 'button' );
	const hint = document.createElement( 'p' );
	const announcer = document.createElement( 'p' );

	totals.className = 'spr-routes-overview__totals';
	allRides.type = 'button';
	allRides.className = 'spr-routes-overview__all';
	allRides.textContent = strings.allRides ?? 'All rides';
	allRides.title = strings.allRidesHint ?? '';
	allRides.hidden = true;
	hint.className = 'spr-routes-overview__hint';
	hint.textContent = strings.chooseRide ?? '';
	hint.hidden = ! settings.chart;
	announcer.className = 'spr-routes-viewer__announce';
	announcer.setAttribute( 'role', 'status' );
	list?.before( totals, allRides );
	list?.after( hint, announcer );

	// Each readable ride's name becomes a button that picks it.
	/** @type {Array<HTMLButtonElement|null>} */
	const buttons = rows.map( ( row, index ) => {
		const name = row.querySelector( '.spr-routes-overview__name' );

		if ( ! rides[ index ] || ! name ) {
			row.classList.add( 'spr-routes-overview__ride--unavailable' );
			return null;
		}

		const button = document.createElement( 'button' );

		button.type = 'button';
		button.className = 'spr-routes-overview__pick';
		button.setAttribute( 'aria-pressed', 'false' );
		// The number, the space after it and the name become the button's
		// text, so screen readers hear "1 West coast", not "1West coast".
		const nodes = [ ...row.childNodes ];

		button.append( ...nodes.slice( 0, nodes.indexOf( name ) + 1 ) );
		row.prepend( button );
		button.addEventListener( 'click', () => pick( index ) );

		return button;
	} );

	/** Fills in each ride's figures and the trip's totals in the current units. */
	const fillFigures = () => {
		const formatter = createFormatter( {
			locale: config.locale,
			distanceUnit: units.distanceUnit,
			elevationUnit: units.elevationUnit,
			durationText: strings.duration ?? '',
			notAvailable,
		} );

		rows.forEach( ( row, index ) => {
			const cell = row.querySelector( '.spr-routes-overview__figures' );
			const profile = profiles[ index ];

			if ( ! cell ) {
				return;
			}

			cell.textContent = profile
				? fill( strings.rideFigures ?? '{distance} · +{gain}', {
						distance: formatter.distance( profile.totals.distance ),
						gain: profile.totals.hasElevation
							? formatter.elevation( profile.totals.gain )
							: notAvailable,
					} )
				: ( strings.rideUnavailable ?? '' );
		} );

		const trip = tripTotals( profiles );

		totals.textContent = fill( strings.tripTotals ?? '', {
			rides: new Intl.NumberFormat( config.locale ).format( trip.rides ),
			distance: formatter.distance( trip.distance ),
			gain: trip.hasElevation
				? formatter.elevation( trip.gain )
				: notAvailable,
		} );
	};

	/**
	 * Marks which ride is picked, in the list and for screen readers.
	 *
	 * @param {string} announcement What to announce.
	 */
	const showPicked = ( announcement ) => {
		buttons.forEach( ( button, index ) =>
			button?.setAttribute(
				'aria-pressed',
				String( index === pickedIndex )
			)
		);
		rows.forEach( ( row, index ) =>
			row.classList.toggle(
				'spr-routes-overview__ride--picked',
				index === pickedIndex
			)
		);
		allRides.hidden = pickedIndex < 0;
		hint.hidden = pickedIndex >= 0 || ! settings.chart;
		announcer.textContent = announcement;
	};

	/** Goes back to the whole trip (design note, Q4). */
	const showAll = () => {
		const previous = buttons[ pickedIndex ];
		const hadFocus = root.ownerDocument.activeElement === allRides;

		panel?.destroy();
		panel = null;
		rideMap = null;
		pickedIndex = -1;

		if ( pickedHost ) {
			pickedHost.hidden = true;
		}

		map?.showAll();
		showPicked( strings.allRidesShown ?? '' );

		// The button just pressed is now hidden, so the focus goes back to the ride.
		if ( hadFocus ) {
			previous?.focus();
		}
	};

	/**
	 * Picks a ride, or goes back to the whole trip if it is picked already.
	 *
	 * @param {number} index The ride's position, from 0.
	 */
	function pick( index ) {
		const ride = rides[ index ];

		if ( index === pickedIndex ) {
			showAll();
			return;
		}

		if ( ! ride ) {
			return;
		}

		if ( panel ) {
			showGradient = panel.gradientShown();
			panel.destroy();
		}

		pickedIndex = index;

		if ( pickedHost ) {
			pickedHost.hidden = false;
		}

		if ( title ) {
			title.textContent = config.rides[ index ]?.title ?? '';
		}

		// Gradients and bands are only needed once a ride is picked (SR-36).
		ride.analysis ??= analyseRide( ride.track, ride.profile );
		const analysis = ride.analysis;

		const current = createRidePanel( {
			host: pickedHost ?? root,
			idBase: `${ root.id || 'spr-routes-overview' }-picked`,
			config,
			name: ride.track.name,
			ride: analysis,
			units,
			showGradient,
			map: () => rideMap,
		} );

		panel = current;
		rideMap =
			map?.pick( index, {
				track: ride.track,
				ride: analysis,
				showGradient,
				onTrackPosition: current.trackPosition,
			} ) ?? null;
		current.render();
		showPicked(
			fill( strings.ridePicked ?? '', {
				number: String( index + 1 ),
				name: config.rides[ index ]?.title ?? '',
			} )
		);
	}

	allRides.addEventListener( 'click', showAll );
	// Escape in the list also goes back to the whole trip.
	list?.addEventListener( 'keydown', ( event ) => {
		if (
			event instanceof KeyboardEvent &&
			event.key === 'Escape' &&
			pickedIndex >= 0
		) {
			event.preventDefault();
			buttons[ pickedIndex ]?.focus();
			showAll();
		}
	} );

	fillFigures();

	map =
		mapHost instanceof HTMLElement
			? dependencies.createMap( mapHost, root, {
					config,
					rides: rides.map( ( ride ) =>
						ride
							? {
									track: ride.track,
									profile: ride.profile,
								}
							: null
					),
					onPick: pick,
					onUnitsToggle: () => {
						units = toggledUnits( units );
						fillFigures();
						panel?.setUnits( units );
						map?.setUnits( units.distanceUnit );
					},
				} )
			: null;

	root.classList.add( 'spr-routes-viewer--ready' );

	return {
		status: 'ready',
		rides: rides.filter( ( ride ) => ride !== null ).length,
	};
}
