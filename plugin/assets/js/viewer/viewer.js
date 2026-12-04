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
import { fill } from '../lib/format.js';
import { parseGpx } from '../lib/gpx.js';
import { fetchText, reasonText } from '../lib/reasons.js';
import { analyseRide } from '../lib/trip.js';
import { warningMessages } from '../lib/warnings.js';
import { createRidePanel } from './ride-panel.js';

/** @typedef {import('../lib/config.js').ViewerConfig} ViewerConfig */
/** @typedef {import('../lib/checks.js').Warning} Warning */
/** @typedef {import('./map.js').ViewerMap} ViewerMap */
/** @typedef {import('./map.js').MapOptions} MapOptions */
/** @typedef {import('./ride-panel.js').Units} Units */

/** Shown if the configuration itself is unreadable, so no translation is available. */
const FALLBACK_UNAVAILABLE = 'This route map is unavailable.';

/**
 * Collaborators, injectable for tests.
 *
 * @typedef {Object} ViewerDependencies
 * @property {(host: HTMLElement, root: HTMLElement, options: MapOptions) => ViewerMap} createMap   Creates the map.
 * @property {(url: string) => Promise<string>}                                         [fetchText] Loads the GPX file.
 * @property {() => number}                                                             [now]       Current time in ms.
 * @property {Record<string, string>}                                                   [strings]   The page's shared strings (SR-31).
 */

/**
 * Result of initialising a viewer.
 *
 * @typedef {Object} ViewerState
 * @property {'ready'|'failed'} status   Whether the viewer is working.
 * @property {Warning[]}        warnings Data warnings found in the file.
 */

/**
 * The other units: metric becomes imperial and back (decision Q5).
 *
 * @param {Units} units The units shown now.
 * @return {Units} The units to show next.
 */
export function toggledUnits( units ) {
	return units.distanceUnit === 'km'
		? { distanceUnit: 'mi', elevationUnit: 'ft' }
		: { distanceUnit: 'km', elevationUnit: 'm' };
}

/**
 * Builds the editors-only notice block.
 *
 * @param {string}   title    Heading.
 * @param {string[]} messages Plain-text messages.
 * @return {HTMLElement} The notice.
 */
export function noticeElement( title, messages ) {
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
 * The "unavailable" message readers see in place of a map that can't be
 * shown; single maps and overviews share it (security review SR-39).
 *
 * @param {Record<string, string>} strings Translated text; English if it has none.
 * @return {HTMLParagraphElement} The message.
 */
export function unavailableMessage( strings ) {
	const message = document.createElement( 'p' );

	message.className = 'spr-routes-viewer__message';
	message.textContent = strings.unavailable ?? FALLBACK_UNAVAILABLE;

	return message;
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
	const message = unavailableMessage( strings );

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
				'',
			dependencies.strings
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

	const ride = analyseRide( track );
	const { profile } = ride;
	const warnings = checkRoute( profile.points, track.emptySegments, now() );
	const mapHost = root.querySelector( '.spr-routes-viewer__map' );
	/** The units this map shows now; the units button switches them (decision Q5). */
	let units = {
		distanceUnit: settings.distanceUnit,
		elevationUnit: settings.elevationUnit,
	};
	/** @type {ViewerMap | null} */
	let map = null;
	const panel = createRidePanel( {
		host: root,
		idBase: root.id || 'spr-routes-viewer',
		config,
		name: track.name,
		ride,
		units,
		showGradient: settings.gradient,
		map: () => map,
	} );

	panel.render();

	// Map.
	map =
		mapHost instanceof HTMLElement
			? dependencies.createMap( mapHost, root, {
					track,
					config,
					profile,
					gradients: ride.gradients,
					bands: ride.bands,
					showGradient: settings.gradient,
					onTrackPosition: panel.trackPosition,
					onUnitsToggle: () => {
						units = toggledUnits( units );
						panel.setUnits( units );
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
