/**
 * Builders for viewer markup in unit tests, mirroring the server's HTML
 * (plugin/src/Rendering/ViewerRenderer.php).
 */

/**
 * Translated strings as the server sends them (English).
 */
export const STRINGS = {
	unavailable: 'This route map is unavailable.',
	noElevation: 'No elevation data in this track.',
	chartLabel:
		'Elevation chart. Use the left and right arrow keys to move along the route.',
	distanceAxis: 'Distance',
	elevationAxis: 'Elevation',
	axisTitle: '{name} ({unit})',
	readout: '{distance} · {elevation}',
	readoutGradient: '{distance} · {elevation} · {gradient}',
	legendTitle: 'Gradient',
	bandDescent3: 'Steep descent',
	bandDescent2: 'Descent',
	bandDescent1: 'Gentle descent',
	bandFlat: 'Flat',
	bandClimb1: 'Gentle climb',
	bandClimb2: 'Climb',
	bandClimb3: 'Steep climb',
	rangeBetween: '{name} ({from} to {to})',
	rangeClimbOpen: '{name} ({from} and over)',
	rangeDescentOpen: '{name} ({from} or steeper)',
	gradientToggle: 'Gradient',
	gradientToggleHint: 'Show or hide gradient colours',
	gradientNote: 'Gradients are worked out over {span} sections.',
	chartZoomIn: 'Zoom in on the chart',
	chartZoomOut: 'Zoom out on the chart',
	wholeRoute: 'Whole route',
	wholeRouteHint: 'Show the whole route on the chart and map',
	sectionFigures: 'Section: {distance} · +{gain} · −{loss}',
	dragRange: '{from} – {to}',
	zoomShowing: 'Showing {from} to {to} of {total}.',
	zoomWhole: 'Showing the whole route.',
	markerLabel: '{distance} along the route',
	unitSwitch: 'km / mi: show distances in miles and feet',
	unitSwitchText: 'km / mi',
	summaryRoute: 'Elevation profile of {distance}.',
	summaryEnds: 'Starts at {start} and finishes at {finish}.',
	summaryExtremes:
		'Lowest point {low} at {lowAt}; highest point {high} at {highAt}.',
	summaryClimb: 'Total climb {gain}, total descent {loss}.',
	summarySteepest: 'Steepest section {gradient} at {at}.',
	summaryNoElevation:
		'Route of {distance}. This track has no elevation data.',
	duration: '{hours} h {minutes} min',
	notAvailable: '—',
	editorsOnly: 'Sprocketry Routes: visible to editors only',
	invalidFile: 'The GPX file could not be read: {reason}',
	warnElevation: 'Implausible elevation at {km} km.',
	warnTimeBackward: 'Timestamps go backwards at {km} km.',
	warnTimeFuture: 'Timestamp in the future at {km} km.',
	warnSpeed:
		'Implausible speed of {speed} km/h at {km} km (possible GPS glitch).',
	warnJump: 'Jump of {jump} m between consecutive points at {km} km.',
	warnEmptySegment: 'Empty track segments ignored: {count}.',
	warnTimeMissing: 'Points with missing or unreadable timestamps: {count}.',
	rideNumber: 'Ride {number}',
	rideFigures: '{distance} · +{gain}',
	tripTotals: 'Rides: {rides} · Distance: {distance} · Climbing: {gain}',
	allRides: 'All rides',
	allRidesHint: 'Show every ride on the map',
	chooseRide: 'Choose a ride to see its elevation profile.',
	ridePicked: 'Showing ride {number}: {name}.',
	allRidesShown: 'Showing all rides.',
	rideUnavailable: 'Route not available',
	rideInvalidFile: 'The GPX file of {name} could not be read: {reason}',
};

/**
 * A configuration as the server writes it.
 *
 * @param {Record<string, unknown>} [overrides] Top-level overrides.
 * @param {Record<string, unknown>} [settings]  Settings overrides.
 * @return {import('../../../plugin/assets/js/lib/config.js').ViewerConfig} Configuration (overrides may make it invalid on purpose).
 */
export function config( overrides = {}, settings = {} ) {
	return /** @type {import('../../../plugin/assets/js/lib/config.js').ViewerConfig} */ ( {
		file: {
			url: 'https://example.test/gpx/taiwan/loop.gpx',
			title: 'loop',
		},
		settings: {
			color: '#00ff00',
			width: 5,
			mapHeight: 400,
			tiles: 'osm',
			distanceUnit: 'km',
			elevationUnit: 'm',
			minElevationSpan: 10,
			chart: true,
			stats: true,
			download: true,
			markers: 'dots',
			scroll: 'modifier',
			gradient: false,
			gradientTrack: false,
			distanceMarkers: true,
			arrows: true,
			unitSwitch: true,
			...settings,
		},
		tiles: {
			osm: {
				label: 'OpenStreetMap',
				url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
				attribution: '&copy; OpenStreetMap',
				maxZoom: 19,
			},
		},
		locale: 'en-AU',
		isEditor: false,
		strings: STRINGS,
		...overrides,
	} );
}

/**
 * Builds a viewer root element and adds it to the document.
 *
 * @param {object|string}                                     configuration Configuration object, or raw JSON text.
 * @param {{chart?: boolean, stats?: boolean, map?: boolean}} [parts]       Which parts to render.
 * @return {HTMLElement} The viewer root.
 */
export function viewerRoot( configuration, parts = {} ) {
	const { chart = true, stats = true, map = true } = parts;
	const json =
		typeof configuration === 'string'
			? configuration
			: JSON.stringify( configuration );

	/**
	 * Creates an element with a class.
	 *
	 * @param {string}      tag       Tag name.
	 * @param {string}      className Class.
	 * @param {HTMLElement} parent    Parent to append to.
	 * @return {HTMLElement} The element.
	 */
	const element = ( tag, className, parent ) => {
		const created = document.createElement( tag );
		created.className = className;
		parent.append( created );
		return created;
	};

	const root = document.createElement( 'div' );
	root.className = 'spr-routes-viewer';
	root.id = 'spr-routes-viewer-1';

	if ( map ) {
		element( 'div', 'spr-routes-viewer__map', root );
	}

	const header = element( 'div', 'spr-routes-viewer__header', root );
	element( 'span', 'spr-routes-viewer__title', header ).textContent = 'loop';

	if ( chart ) {
		element( 'div', 'spr-routes-viewer__chart', root );
	}

	if ( stats ) {
		const body = element(
			'tbody',
			'',
			element( 'table', 'spr-routes-viewer__stats', root )
		);

		for ( const key of [
			'name',
			'distance',
			'min-elevation',
			'max-elevation',
			'gain',
			'loss',
			'duration',
		] ) {
			const row = element( 'tr', '', body );
			element( 'th', '', row ).textContent = key;
			const cell = element( 'td', '', row );
			cell.dataset.stat = key;
			cell.textContent = '—';
		}
	}

	const script = element( 'script', 'spr-routes-viewer__config', root );
	script.setAttribute( 'type', 'application/json' );
	script.textContent = json;
	document.body.append( root );

	return root;
}

/**
 * A Trip overview configuration as the server writes it.
 *
 * @param {string[]}                [titles]    The rides' titles, in order.
 * @param {Record<string, unknown>} [overrides] Top-level overrides.
 * @param {Record<string, unknown>} [settings]  Settings overrides.
 * @return {import('../../../plugin/assets/js/lib/config.js').OverviewConfig} Configuration.
 */
export function overviewConfig(
	titles = [ 'day-1', 'day-2', 'day-3' ],
	overrides = {},
	settings = {}
) {
	const { file, ...shared } = config( {}, settings );

	return /** @type {import('../../../plugin/assets/js/lib/config.js').OverviewConfig} */ ( {
		...shared,
		rides: titles.map( ( title ) => ( {
			url: `https://example.test/gpx/trip/${ title }.gpx`,
			title,
		} ) ),
		...overrides,
	} );
}

/**
 * Builds a Trip overview root element, as ViewerRenderer::render_overview
 * writes it, and adds it to the document.
 *
 * @param {import('../../../plugin/assets/js/lib/config.js').OverviewConfig|string} configuration Configuration object, or raw JSON text.
 * @param {{chart?: boolean, stats?: boolean, map?: boolean, titles?: string[]}}    [parts]       Which parts to render, and the rides' titles if the configuration is text.
 * @return {HTMLElement} The overview root.
 */
export function overviewRoot( configuration, parts = {} ) {
	const { chart = true, stats = true, map = true } = parts;
	const titles =
		typeof configuration === 'string'
			? ( parts.titles ?? [] )
			: configuration.rides.map( ( ride ) => ride.title );
	const json =
		typeof configuration === 'string'
			? configuration
			: JSON.stringify( configuration );
	const root = document.createElement( 'div' );
	const rows = titles
		.map(
			( title, index ) =>
				`<li class="spr-routes-overview__ride spr-routes-ride--${
					( index % 8 ) + 1
				}" data-ride="${ index }"><span class="spr-routes-overview__number">${
					index + 1
				}</span> <span class="spr-routes-overview__name" id="spr-routes-overview-1-ride-${
					index + 1
				}">${ title }</span><span class="spr-routes-overview__figures"></span><a class="spr-routes-overview__download" href="#">Download GPX</a></li>`
		)
		.join( '' );
	const statRows = [
		'name',
		'distance',
		'min-elevation',
		'max-elevation',
		'gain',
		'loss',
		'duration',
	]
		.map(
			( key ) =>
				`<tr><th>${ key }</th><td data-stat="${ key }">—</td></tr>`
		)
		.join( '' );

	root.className = 'spr-routes-viewer spr-routes-overview';
	root.id = 'spr-routes-overview-1';
	// eslint-disable-next-line no-unsanitized/property -- test markup only: the titles are fixed strings from the tests.
	root.innerHTML = `<div class="spr-routes-overview__layout">${
		map ? '<div class="spr-routes-viewer__map"></div>' : ''
	}<div class="spr-routes-overview__rides"><ol class="spr-routes-overview__list">${ rows }</ol></div></div><div class="spr-routes-overview__picked" hidden><div class="spr-routes-viewer__header"><span class="spr-routes-viewer__title"></span></div>${
		chart ? '<div class="spr-routes-viewer__chart"></div>' : ''
	}${
		stats
			? `<table class="spr-routes-viewer__stats"><tbody>${ statRows }</tbody></table>`
			: ''
	}</div><script type="application/json" class="spr-routes-viewer__config"></script>`;
	/** @type {HTMLElement} */ (
		root.querySelector( '.spr-routes-viewer__config' )
	).textContent = json;
	document.body.append( root );

	return root;
}
