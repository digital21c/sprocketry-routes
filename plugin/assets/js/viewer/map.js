/**
 * Leaflet maps: a viewer's map with its one ride, and a Trip overview map
 * with every ride of a trip. Both share the map frame (tiles, controls,
 * scroll handling) and the drawing of one ride (track, markers, position dot
 * linked to the chart).
 *
 * This module and admin/preview-map.js are the only ones that talk to
 * Leaflet (the global `L` from the vendored leaflet.js). It is thin glue,
 * tested end to end rather than in unit tests (see vitest.config.js); its
 * pure parts live in lib/ (security review SR-41).
 *
 * @module viewer/map
 */

/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/config.js').ViewerConfig} ViewerConfig */
/** @typedef {import('../lib/gradient.js').Gradients} Gradients */
/** @typedef {import('../lib/gradient.js').BandScale} BandScale */
/** @typedef {import('../lib/zoom.js').Section} Section */
/** @typedef {import('../lib/config.js').ViewerSettings} ViewerSettings */
/** @typedef {import('../lib/config.js').TileProvider} TileProvider */
/** @typedef {import('../lib/config.js').OverviewConfig} OverviewConfig */
/** @typedef {import('../lib/trip.js').RideAnalysis} RideAnalysis */

import { bandRuns } from '../lib/gradient.js';
import { METRES_PER_MILE, fill } from '../lib/format.js';
import { escapeHtml } from '../lib/html.js';
import {
	OVERVIEW_POINTS,
	colourSlot,
	thinSegments,
	tripEnds,
} from '../lib/trip.js';
import { frameThrottle } from '../lib/throttle.js';
import { pieceLine, sectionPieces } from '../lib/zoom.js';
import {
	directionArrows,
	distanceMarkers,
	markerSpacing,
	metresPerPixel,
	nearestPointIndex,
} from '../lib/track-marks.js';

/** How far from the track a mouse pointer still counts as on it, in pixels. */
const HOVER_PIXELS = 20;

/** How far from the track a tap still counts as on it, in pixels (fingers are wide). */
const TAP_PIXELS = 30;

/** Rough gap between direction arrows on screen, in pixels. */
const ARROW_PIXELS = 160;

/** Closest an arrow may come to a distance marker, the start or the finish, in pixels. */
const ARROW_CLEARANCE = 24;

/** How long the scroll hint stays visible, in milliseconds. */
const HINT_MS = 1500;

/** Smallest time between Ctrl + scroll zoom steps, in milliseconds. */
const WHEEL_ZOOM_INTERVAL_MS = 200;

/**
 * Map layer holding the position dot. Leaflet draws shapes such as the dot
 * below every marker, so the start and finish markers, distance labels and
 * arrows would hide it (1.0.0). Its own layer puts it above them, yet below
 * Leaflet's tooltips (650), popups (700) and controls.
 */
const POSITION_PANE = 'sprRoutesPosition';

/** Stacking order of the position dot's layer: above Leaflet's markers (600). */
const POSITION_PANE_Z = '640';

/** Gap kept between a fitted track and the map's edges, in pixels. */
const FIT_PADDING = 16;

/**
 * Raises the start marker above the finish marker. Leaflet stacks markers by
 * their height on screen, so on a loop, where the two are a pixel or two
 * apart, either could cover the other from ride to ride (1.0.0).
 */
const START_Z_OFFSET = 100;

/**
 * Map options.
 *
 * @typedef {Object} MapOptions
 * @property {Track}                   track             Parsed track (segments and waypoints).
 * @property {ViewerConfig}            config            Viewer configuration.
 * @property {Profile}                 [profile]         Route profile, for distance markers, arrows and track hover.
 * @property {Gradients|null}          [gradients]       Gradients, for colouring the track.
 * @property {BandScale|null}          [bands]           The ride's bands, for colouring the track.
 * @property {boolean}                 [showGradient]    Whether gradient display starts on.
 * @property {(index: number) => void} [onTrackPosition] Called with a point index when the pointer or a tap is on the track.
 * @property {() => void}              [onUnitsToggle]   Called when the units button is pressed.
 */

/**
 * The map as seen by the viewer.
 *
 * @typedef {Object} ViewerMap
 * @property {(point: {lat: number, lon: number}) => void}              showPosition Moves the position dot.
 * @property {(unit: 'km'|'mi') => void}                                setUnits     Shows distances in another unit (scale bar, markers, units button).
 * @property {(on: boolean) => void}                                    setGradient  Switches the track's gradient colours on or off (when the track is coloured).
 * @property {(section: import('../lib/zoom.js').Section|null) => void} showSection  Fits a stretch of the route and draws the rest fainter; null shows the whole route.
 */

/** @typedef {import('../lib/profile.js').Profile} Profile */

/**
 * Creates a direction arrow: a dark arrowhead with a white outline, so it
 * stands out against any track colour, gradient band or map background.
 *
 * @return {SVGSVGElement} The arrow, pointing north until rotated.
 */
function arrowShape() {
	const namespace = 'http://www.w3.org/2000/svg';
	const shape = /** @type {SVGSVGElement} */ (
		document.createElementNS( namespace, 'svg' )
	);
	const path = document.createElementNS( namespace, 'path' );

	shape.setAttribute( 'class', 'spr-routes-arrow__shape' );
	shape.setAttribute( 'viewBox', '0 0 16 16' );
	shape.setAttribute( 'aria-hidden', 'true' );
	path.setAttribute( 'class', 'spr-routes-arrow__path' );
	path.setAttribute( 'd', 'M8 1.5L14.5 14.5L8 11L1.5 14.5Z' );
	shape.append( path );

	return shape;
}

/**
 * Creates a toolbar button as a Leaflet control.
 *
 * @param {L.ControlPosition} position Leaflet control corner.
 * @param {string}            name     Accessible name.
 * @param {string}            icon     CSS modifier for the icon.
 * @param {() => void}        onClick  Click handler.
 * @return {{control: L.Control, button: HTMLButtonElement}} The control and its button.
 */
function buttonControl( position, name, icon, onClick ) {
	const bar = L.DomUtil.create( 'div', 'leaflet-bar spr-routes-control' );
	const button = L.DomUtil.create(
		'button',
		`spr-routes-control__button spr-routes-control__button--${ icon }`,
		bar
	);

	button.type = 'button';
	button.title = name;
	button.setAttribute( 'aria-label', name );
	L.DomEvent.disableClickPropagation( bar );
	L.DomEvent.on( button, 'click', onClick );

	const Control = L.Control.extend( { onAdd: () => bar } );

	return { control: new Control( { position } ), button };
}

/**
 * A Leaflet map with its tiles and controls, but nothing drawn on it yet.
 *
 * @typedef {Object} BaseMap
 * @property {L.Map}                     map      The Leaflet map.
 * @property {(unit: 'km'|'mi') => void} setUnits Shows the scale bar and units button in another unit.
 */

/**
 * Creates a map with its tiles, layer switcher, zoom, reset, full screen and
 * units controls, and the scroll and touch handling every map shares.
 *
 * @param {HTMLElement}                                                                                      host     Element to draw the map into.
 * @param {HTMLElement}                                                                                      root     The whole viewer or overview (made full screen).
 * @param {{settings: ViewerSettings, strings: Record<string, string>, tiles: Record<string, TileProvider>}} config   Settings, text and tile providers.
 * @param {{onReset: () => void, onUnitsToggle?: (() => void)|undefined}}                                    handlers What the reset and units buttons do.
 * @return {BaseMap} The map.
 * @throws {Error} If Leaflet cannot create the map in its host element.
 */
export function createBaseMap( host, root, config, handlers ) {
	const { settings, strings } = config;
	const { onReset, onUnitsToggle } = handlers;
	let unit = settings.distanceUnit;
	const touch = L.Browser.mobile;
	// "modifier" (the default): page scrolling must not zoom or pan the map,
	// so the wheel zooms only with Ctrl/⌘ and on phones one finger scrolls the
	// page. "direct": the wheel zooms and one finger moves the map, as GPX
	// Viewer did (settings release, decision Q4).
	const direct = settings.scroll === 'direct';

	const map = L.map( host, {
		scrollWheelZoom: direct,
		dragging: direct || ! touch,
		zoomSnap: 0.5,
		zoomControl: false,
	} );

	map.createPane( POSITION_PANE ).style.zIndex = POSITION_PANE_Z;

	// Leaflet's own controls in the site's language (code review CR-35).
	L.control
		.zoom( {
			zoomInTitle: strings.zoomIn ?? 'Zoom in',
			zoomOutTitle: strings.zoomOut ?? 'Zoom out',
		} )
		.addTo( map );

	/** @type {Record<string, L.TileLayer>} */
	const baseLayers = {};
	/** @type {L.TileLayer | undefined} */
	let initialLayer;

	for ( const [ key, provider ] of Object.entries( config.tiles ) ) {
		const layer = L.tileLayer( provider.url, {
			attribution: provider.attribution,
			maxZoom: provider.maxZoom,
			subdomains: 'abc',
		} );

		// Leaflet inserts layer names as HTML; labels are plain text (CR-02).
		baseLayers[ escapeHtml( provider.label ) ] = layer;

		if ( key === settings.tiles ) {
			initialLayer = layer;
		}
	}

	initialLayer?.addTo( map );
	const layers = L.control
		.layers( baseLayers, undefined, { position: 'topright' } )
		.addTo( map );
	const layersToggle = layers
		.getContainer()
		?.querySelector( '.leaflet-control-layers-toggle' );

	if ( layersToggle instanceof HTMLElement ) {
		layersToggle.title = strings.mapLayers ?? 'Layers';
		layersToggle.setAttribute( 'aria-label', layersToggle.title );
	}
	/** @type {L.Control.Scale | undefined} */
	let scale;

	/** Shows the scale bar in the current unit. */
	const showScale = () => {
		scale?.remove();
		scale = L.control
			.scale( {
				position: 'bottomleft',
				metric: unit === 'km',
				imperial: unit === 'mi',
			} )
			.addTo( map );
	};

	showScale();

	// The credit line shares the bottom edge with the scale bar: on a narrow
	// map it wraps beside the scale bar instead of covering it (1.0.0).
	map.attributionControl
		.getContainer()
		?.parentElement?.classList.add( 'spr-routes-viewer__credits' );

	// Reset view.
	buttonControl(
		'topleft',
		strings.resetView ?? 'Reset map view',
		'reset',
		onReset
	).control.addTo( map );

	// Full screen and, inside it, a button to show or hide the chart panel.
	if ( typeof root.requestFullscreen === 'function' ) {
		const fullscreen = buttonControl(
			'topright',
			strings.enterFullscreen ?? 'Full screen',
			'fullscreen',
			() => {
				if ( document.fullscreenElement === root ) {
					void document.exitFullscreen();
				} else {
					void root.requestFullscreen();
				}
			}
		);
		const chartToggle = buttonControl(
			'topright',
			strings.toggleChart ?? 'Chart',
			'chart',
			() => {
				const hidden = root.classList.toggle(
					'spr-routes-viewer--chart-hidden'
				);

				// Pressed while the chart shows (code review CR-35).
				chartToggle.button.setAttribute(
					'aria-pressed',
					String( ! hidden )
				);
			}
		);

		fullscreen.control.addTo( map );
		chartToggle.control.addTo( map );
		fullscreen.button.setAttribute( 'aria-pressed', 'false' );
		chartToggle.button.setAttribute( 'aria-pressed', 'true' );

		document.addEventListener( 'fullscreenchange', () => {
			const active = document.fullscreenElement === root;
			const name = active
				? ( strings.exitFullscreen ?? 'Exit full screen' )
				: ( strings.enterFullscreen ?? 'Full screen' );

			fullscreen.button.setAttribute( 'aria-pressed', String( active ) );
			fullscreen.button.setAttribute( 'aria-label', name );
			fullscreen.button.title = name;
			root.classList.toggle( 'spr-routes-viewer--fullscreen', active );

			if ( ! active ) {
				root.classList.remove( 'spr-routes-viewer--chart-hidden' );
				chartToggle.button.setAttribute( 'aria-pressed', 'true' );
			}

			map.invalidateSize();
		} );
	}

	// Scroll and touch hint.
	const hint = L.DomUtil.create( 'div', 'spr-routes-viewer__hint', host );
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let hintTimer;

	/**
	 * Shows a hint over the map for a moment.
	 *
	 * @param {string} message Hint text.
	 */
	const showHint = ( message ) => {
		hint.textContent = message;
		hint.classList.add( 'spr-routes-viewer__hint--visible' );
		clearTimeout( hintTimer );
		hintTimer = setTimeout(
			() => hint.classList.remove( 'spr-routes-viewer__hint--visible' ),
			HINT_MS
		);
	};

	const isMac = /Mac|iP(hone|ad|od)/.test(
		navigator.platform || navigator.userAgent
	);
	let lastWheelZoom = 0;

	host.addEventListener(
		'wheel',
		( event ) => {
			if ( direct ) {
				return;
			}

			if ( ! event.ctrlKey && ! event.metaKey ) {
				showHint(
					isMac
						? ( strings.scrollHintMac ?? '' )
						: ( strings.scrollHint ?? '' )
				);
				return;
			}

			event.preventDefault();

			if ( event.timeStamp - lastWheelZoom >= WHEEL_ZOOM_INTERVAL_MS ) {
				lastWheelZoom = event.timeStamp;
				map.setZoomAround(
					map.mouseEventToContainerPoint( event ),
					map.getZoom() + ( event.deltaY < 0 ? 1 : -1 )
				);
			}
		},
		{ passive: false }
	);

	if ( touch && ! direct ) {
		host.addEventListener(
			'touchmove',
			( event ) => {
				if ( event.touches.length === 1 ) {
					showHint( strings.touchHint ?? '' );
				}
			},
			{ passive: true }
		);
	}

	// Units button: switches this map between metric and imperial.
	/** @type {HTMLButtonElement | undefined} */
	let unitsButton;

	if ( settings.unitSwitch && onUnitsToggle ) {
		const bar = L.DomUtil.create( 'div', 'leaflet-bar spr-routes-control' );

		unitsButton = L.DomUtil.create(
			'button',
			'spr-routes-control__button spr-routes-control__button--units',
			bar
		);
		unitsButton.type = 'button';
		unitsButton.textContent = strings.unitSwitchText ?? 'km / mi';
		// The name starts with the visible text, so speech input reaches it (WCAG 2.5.3, CR-12).
		unitsButton.title =
			strings.unitSwitch ?? 'km / mi: show distances in miles and feet';
		unitsButton.setAttribute( 'aria-label', unitsButton.title );
		unitsButton.setAttribute( 'aria-pressed', String( unit === 'mi' ) );
		L.DomEvent.disableClickPropagation( bar );
		L.DomEvent.on( unitsButton, 'click', onUnitsToggle );

		const Control = L.Control.extend( { onAdd: () => bar } );

		new Control( { position: 'topleft' } ).addTo( map );
	}

	return {
		map,
		setUnits: ( next ) => {
			unit = next;
			unitsButton?.setAttribute(
				'aria-pressed',
				String( unit === 'mi' )
			);
			showScale();
		},
	};
}

/**
 * Adds a start, finish or waypoint marker with an accessible name.
 *
 * @param {L.Map|L.LayerGroup} layer Where to add it.
 * @param {'dots'|'pins'}      style Marker style setting.
 * @param {L.LatLngExpression} at    Position.
 * @param {string}             kind  CSS modifier: start, finish or waypoint.
 * @param {string}             name  Accessible name.
 * @return {L.Marker} The marker.
 */
function addMarker( layer, style, at, kind, name ) {
	return L.marker( at, {
		icon:
			style === 'pins'
				? L.divIcon( {
						className: `spr-routes-pin spr-routes-pin--${ kind }`,
						iconSize: [ 24, 32 ],
						iconAnchor: [ 12, 32 ],
						popupAnchor: [ 0, -30 ],
					} )
				: L.divIcon( {
						className: `spr-routes-marker spr-routes-marker--${ kind }`,
						iconSize: [ 18, 18 ],
					} ),
		title: name,
		alt: name,
		keyboard: kind === 'waypoint',
		zIndexOffset: kind === 'start' ? START_Z_OFFSET : 0,
	} ).addTo( layer );
}

/**
 * Padding for fitting a track in view: clear of the map's edges, and above
 * the credit line and scale bar along its bottom, which can take two or three
 * lines on a phone (1.0.0).
 *
 * @param {L.Map} map The map.
 * @return {L.FitBoundsOptions} Options for fitBounds.
 */
function fitOptions( map ) {
	let bottom = 0;

	for ( const corner of map
		.getContainer()
		.querySelectorAll( '.leaflet-bottom' ) ) {
		if ( corner instanceof HTMLElement ) {
			bottom = Math.max( bottom, corner.offsetHeight );
		}
	}

	return {
		paddingTopLeft: [ FIT_PADDING, FIT_PADDING ],
		paddingBottomRight: [ FIT_PADDING, FIT_PADDING + bottom ],
	};
}

/**
 * Fits the first view a second time, at once. Leaflet adds the tiles' credit
 * line only once the map has a view, so the first fit could not allow for
 * its height; on a phone it can take three lines (1.0.0).
 *
 * @param {L.Map}                          map  The map.
 * @param {() => L.LatLngBoundsExpression} view What to fit.
 */
function firstFitAgain( map, view ) {
	map.fitBounds( view(), { ...fitOptions( map ), animate: false } );
}

/**
 * Options for drawing one ride.
 *
 * @typedef {Object} RideLayerOptions
 * @property {Track}                                                                       track             Parsed track (segments and waypoints).
 * @property {{settings: ViewerSettings, strings: Record<string, string>, locale: string}} config            Settings, text and language.
 * @property {Profile}                                                                     [profile]         Route profile, for distance markers, arrows and track hover.
 * @property {Gradients|null}                                                              [gradients]       Gradients, for colouring the track.
 * @property {BandScale|null}                                                              [bands]           The ride's bands, for colouring the track.
 * @property {boolean}                                                                     [showGradient]    Whether gradient display starts on.
 * @property {(index: number) => void}                                                     [onTrackPosition] Called with a point index when the pointer or a tap is on the track.
 * @property {string}                                                                      [colourClass]     CSS class giving the ride its Trip overview colour; without it the track colour setting is used.
 * @property {boolean}                                                                     [ends]            Whether to mark the ride's start and finish (default true).
 */

/**
 * One ride drawn on a map.
 *
 * @typedef {Object} RideLayer
 * @property {() => L.LatLngBounds}                        view         The section shown, or the whole ride.
 * @property {(on: boolean) => void}                       setGradient  Switches the gradient colours on or off (when the track is coloured).
 * @property {(section: Section|null) => void}             showSection  Draws a stretch of the ride over the rest, drawn fainter; null shows the whole ride.
 * @property {(unit: 'km'|'mi') => void}                   setUnits     Redraws the distance markers in another unit.
 * @property {(point: {lat: number, lon: number}) => void} showPosition Moves the position dot.
 * @property {() => void}                                  remove       Takes the ride off the map.
 */

/**
 * Draws one ride: its track, markers, distance markers and arrows, the
 * position dot, the zoomed section and two-way hover.
 *
 * @param {L.Map}            map     The map.
 * @param {HTMLElement}      host    The map's element.
 * @param {RideLayerOptions} options What to draw.
 * @param {'km'|'mi'}        unit    Distance unit of the markers at first.
 * @return {RideLayer} The ride on the map.
 */
export function drawRide(
	map,
	host,
	{
		track,
		config,
		profile,
		gradients,
		bands,
		showGradient = false,
		onTrackPosition,
		colourClass,
		ends = true,
	},
	unit
) {
	const { settings, strings } = config;
	// A Trip overview ride gets its colour from CSS (design note, Q5).
	const colour = colourClass
		? { className: `spr-routes-ride-line ${ colourClass }` }
		: { color: settings.color, className: '' };

	// The track, one line per segment.
	/** @type {L.LatLngExpression[]} */
	const allPoints = [];

	// The plain track, and (when the track is coloured) the gradient-coloured
	// one; the gradient toggle shows one or the other.
	const plainTrack = L.layerGroup();
	const colouredTrack = L.layerGroup();
	const colourTrack = settings.gradientTrack && gradients && bands && profile;
	let offset = 0;

	for ( const segment of track.segments ) {
		const latLngs = segment.map( ( point ) =>
			L.latLng( point.lat, point.lon )
		);

		// One at a time: spreading a long segment into push() overflows the call
		// stack above about 120,000 points, and uploads allow 200,000.
		for ( const latLng of latLngs ) {
			allPoints.push( latLng );
		}

		L.polyline( latLngs, {
			...colour,
			weight: settings.width,
			interactive: false,
			className: `spr-routes-track-base ${ colour.className }`,
		} ).addTo( plainTrack );

		if ( colourTrack ) {
			// One line per run of the same gradient band, within this segment.
			const indices = segment.map( ( _point, index ) => offset + index );

			for ( const run of bandRuns(
				gradients.perPoint,
				indices,
				bands.bandOf
			) ) {
				L.polyline(
					run.indices.map(
						( index ) =>
							/** @type {L.LatLng} */ (
								latLngs[ index - offset ]
							)
					),
					{
						weight: settings.width,
						interactive: false,
						className: `spr-routes-track spr-routes-track--${ run.band } spr-routes-track-base`,
					}
				).addTo( colouredTrack );
			}
		}

		offset += segment.length;
	}

	// While zoomed, the section is drawn again on top of the track, which CSS
	// makes fainter (drag to zoom, decision Q2).
	const sectionTrack = L.layerGroup();
	/** @type {Section|null} */
	let shownSection = null;
	/** @type {L.LatLngBounds|null} */
	let sectionBounds = null;
	let gradientOn = showGradient;
	/** @type {L.CircleMarker | undefined} */
	let dot;

	/** Draws the section shown, if any, over the track. */
	const drawSection = () => {
		sectionTrack.clearLayers();
		sectionTrack.remove();
		sectionBounds = null;
		host.classList.toggle(
			'spr-routes-viewer__map--section',
			Boolean( shownSection )
		);

		if ( ! shownSection || ! profile ) {
			return;
		}

		/** @type {L.LatLng[]} */
		const covered = [];

		for ( const piece of sectionPieces( profile.points, shownSection ) ) {
			/**
			 * The piece's positions for some of its points (lib/zoom.js).
			 *
			 * @param {number[]} indices Points of the piece.
			 * @param {boolean}  first   Whether to start at the piece's start.
			 * @param {boolean}  last    Whether to end at the piece's end.
			 * @return {L.LatLng[]} Positions.
			 */
			const line = ( indices, first, last ) =>
				pieceLine( profile.points, piece, indices, first, last ).map(
					( at ) => L.latLng( at.lat, at.lon )
				);

			const runs =
				colourTrack && gradientOn && piece.indices.length > 0
					? [
							...bandRuns(
								gradients.perPoint,
								piece.indices,
								bands.bandOf
							),
						]
					: [];

			if ( runs.length > 0 ) {
				runs.forEach( ( run, position ) =>
					L.polyline(
						line(
							run.indices,
							position === 0,
							position === runs.length - 1
						),
						{
							weight: settings.width,
							interactive: false,
							className: `spr-routes-track spr-routes-track--${ run.band } spr-routes-track-section`,
						}
					).addTo( sectionTrack )
				);
			} else {
				L.polyline( line( piece.indices, true, true ), {
					...colour,
					weight: settings.width,
					interactive: false,
					className: `spr-routes-track-section ${ colour.className }`,
				} ).addTo( sectionTrack );
			}

			for ( const position of line( piece.indices, true, true ) ) {
				covered.push( position );
			}
		}

		sectionBounds = covered.length > 0 ? L.latLngBounds( covered ) : null;
		sectionTrack.addTo( map );
		// The position dot stays on top of the redrawn section.
		dot?.bringToFront();
	};

	/**
	 * Shows the coloured track when gradient display is on and the track is coloured.
	 *
	 * @param {boolean} on Whether gradient display is on.
	 */
	const showTrack = ( on ) => {
		const coloured = Boolean( colourTrack ) && on;

		gradientOn = on;
		( coloured ? plainTrack : colouredTrack ).remove();
		( coloured ? colouredTrack : plainTrack ).addTo( map );
		drawSection();
	};

	showTrack( showGradient );

	const bounds = L.latLngBounds( allPoints );

	// Start, finish and waypoints.
	const pins = L.layerGroup().addTo( map );
	const first = allPoints[ 0 ];
	const last = allPoints[ allPoints.length - 1 ];

	if ( ends && first && last ) {
		addMarker(
			pins,
			settings.markers,
			first,
			'start',
			strings.start ?? 'Start'
		);
		addMarker(
			pins,
			settings.markers,
			last,
			'finish',
			strings.finish ?? 'Finish'
		);
	}

	for ( const waypoint of track.waypoints ) {
		const name = waypoint.name || ( strings.waypoint ?? 'Waypoint' );
		// The popup is a text node, so names from the file are never read as HTML.
		const content = document.createElement( 'span' );

		content.textContent = name;
		addMarker(
			pins,
			settings.markers,
			[ waypoint.lat, waypoint.lon ],
			'waypoint',
			name
		).bindPopup( content );
	}

	// Distance markers and direction arrows, redrawn for each zoom level and
	// only where the map shows them.
	const marks = L.layerGroup().addTo( map );
	const whole = new Intl.NumberFormat( config.locale || 'en', {
		maximumFractionDigits: 0,
	} );

	/** Redraws the markers and arrows for the current view and unit. */
	const drawMarks = () => {
		marks.clearLayers();

		if (
			! profile ||
			( ! settings.distanceMarkers && ! settings.arrows )
		) {
			return;
		}

		const scale = metresPerPixel( map.getCenter().lat, map.getZoom() );
		const visible = map.getBounds().pad( 0.2 );
		const unitMetres = unit === 'km' ? 1000 : METRES_PER_MILE;
		// Places arrows must keep clear of: the start, the finish and every marker shown.
		const endPoints = [
			profile.points[ 0 ],
			profile.points[ profile.points.length - 1 ],
		].flatMap( ( point ) =>
			point ? [ map.latLngToLayerPoint( [ point.lat, point.lon ] ) ] : []
		);
		/** @type {L.Point[]} */
		const taken = [ ...endPoints ];

		if ( settings.distanceMarkers ) {
			for ( const marker of distanceMarkers(
				profile.points,
				markerSpacing( scale, unitMetres )
			) ) {
				if ( ! visible.contains( [ marker.lat, marker.lon ] ) ) {
					continue;
				}

				const value = whole.format( marker.distance / unitMetres );
				const label = document.createElement( 'span' );

				label.textContent = value;
				label.setAttribute( 'role', 'img' );
				label.setAttribute(
					'aria-label',
					fill( strings.markerLabel ?? '{distance}', {
						distance: `${ value } ${ unit }`,
					} )
				);
				taken.push(
					map.latLngToLayerPoint( [ marker.lat, marker.lon ] )
				);
				L.marker( [ marker.lat, marker.lon ], {
					icon: L.divIcon( {
						className: 'spr-routes-distance',
						html: label,
						iconSize: [ 26, 18 ],
					} ),
					interactive: false,
					keyboard: false,
				} ).addTo( marks );
			}
		}

		if ( settings.arrows ) {
			for ( const arrow of directionArrows(
				profile.points,
				scale * ARROW_PIXELS
			) ) {
				const at = map.latLngToLayerPoint( [ arrow.lat, arrow.lon ] );

				if (
					! visible.contains( [ arrow.lat, arrow.lon ] ) ||
					taken.some(
						( point ) => point.distanceTo( at ) < ARROW_CLEARANCE
					)
				) {
					continue;
				}

				const shape = arrowShape();

				shape.style.transform = `rotate(${ arrow.bearing.toFixed( 0 ) }deg)`;
				L.marker( [ arrow.lat, arrow.lon ], {
					icon: L.divIcon( {
						className: 'spr-routes-arrow',
						html: shape,
						iconSize: [ 16, 16 ],
					} ),
					interactive: false,
					keyboard: false,
				} ).addTo( marks );
			}
		}
	};

	map.on( 'zoomend moveend', drawMarks );
	// Now if the map already shows somewhere, or once it is first fitted.
	map.whenReady( drawMarks );

	// Two-way hover: the pointer (or a tap) near the track moves the chart.
	/** @type {Array<[string, L.LeafletEventHandlerFn]>} */
	const hoverHandlers = [];
	/** @type {import('../lib/throttle.js').FrameThrottle<L.Point>|null} */
	let hover = null;

	if ( profile && onTrackPosition ) {
		const segments = profile.points.map( ( point ) => point.segment );
		/** @type {Array<{x: number, y: number}> | null} */
		let pixels = null;

		/**
		 * Reports the route point nearest a map position, if it is near the track.
		 *
		 * @param {L.Point} at        Position in the map's layer pixels.
		 * @param {number}  tolerance Largest distance from the track, in pixels.
		 */
		const report = ( at, tolerance ) => {
			pixels ??= profile.points.map( ( point ) =>
				map.latLngToLayerPoint( [ point.lat, point.lon ] )
			);

			const index = nearestPointIndex( pixels, segments, at, tolerance );

			if ( index !== null ) {
				onTrackPosition( index );
			}
		};

		// At most once per frame, however fast the mouse moves.
		hover = frameThrottle( ( at ) => report( at, HOVER_PIXELS ) );

		hoverHandlers.push(
			[
				'zoomend viewreset',
				() => {
					pixels = null;
				},
			],
			[
				'mousemove',
				( event ) =>
					hover?.run(
						/** @type {L.LeafletMouseEvent} */ ( event ).layerPoint
					),
			],
			[
				'click',
				( event ) =>
					report(
						/** @type {L.LeafletMouseEvent} */ ( event ).layerPoint,
						TAP_PIXELS
					),
			]
		);

		for ( const [ type, handler ] of hoverHandlers ) {
			map.on( type, handler );
		}
	}

	return {
		view: () => sectionBounds ?? bounds,
		setGradient: showTrack,
		showSection: ( section ) => {
			shownSection = section;
			drawSection();
		},
		setUnits: ( next ) => {
			unit = next;
			drawMarks();
		},
		showPosition: ( point ) => {
			const at = L.latLng( point.lat, point.lon );

			if ( dot ) {
				dot.setLatLng( at );
				return;
			}

			dot = L.circleMarker( at, {
				pane: POSITION_PANE,
				radius: 7,
				color: '#ffffff',
				weight: 3,
				fillColor: settings.color,
				fillOpacity: 1,
				interactive: false,
				className: colourClass
					? `spr-routes-position spr-routes-ride-dot ${ colourClass }`
					: 'spr-routes-position',
			} ).addTo( map );
		},
		remove: () => {
			for ( const layer of [
				plainTrack,
				colouredTrack,
				sectionTrack,
				pins,
				marks,
			] ) {
				layer.remove();
			}

			dot?.remove();
			// A hover update queued for this ride must not run (SR-34).
			hover?.stop();
			host.classList.remove( 'spr-routes-viewer__map--section' );
			map.off( 'zoomend moveend', drawMarks );

			for ( const [ type, handler ] of hoverHandlers ) {
				map.off( type, handler );
			}
		},
	};
}

/**
 * Creates the Leaflet map for a viewer: the map with one ride on it.
 *
 * @param {HTMLElement} host    Element to draw the map into.
 * @param {HTMLElement} root    The whole viewer (made full screen).
 * @param {MapOptions}  options Map options.
 * @return {ViewerMap} The map.
 * @throws {Error} If Leaflet cannot create the map in its host element.
 */
export function createLeafletMap( host, root, options ) {
	const { config } = options;
	/** Fits the section shown, or the whole track, in view. */
	const fit = () => map.fitBounds( ride.view(), fitOptions( map ) );
	const base = createBaseMap( host, root, config, {
		onReset: () => fit(),
		onUnitsToggle: options.onUnitsToggle,
	} );
	const { map } = base;
	const ride = drawRide( map, host, options, config.settings.distanceUnit );

	fit();
	firstFitAgain( map, () => ride.view() );

	return {
		setGradient: ride.setGradient,
		showSection: ( section ) => {
			ride.showSection( section );
			fit();
		},
		setUnits: ( unit ) => {
			base.setUnits( unit );
			ride.setUnits( unit );
		},
		showPosition: ride.showPosition,
	};
}

/**
 * A ride of a Trip overview map, as the map draws it.
 *
 * @typedef {Object} OverviewRide
 * @property {Track}   track   Parsed track.
 * @property {Profile} profile Its profile.
 */

/**
 * Trip overview map options.
 *
 * @typedef {Object} OverviewMapOptions
 * @property {OverviewConfig}           config          The overview's configuration.
 * @property {Array<OverviewRide|null>} rides           Each ride, or null if it couldn't be read.
 * @property {(index: number) => void}  onPick          Called when a reader clicks a ride's line or number.
 * @property {() => void}               [onUnitsToggle] Called when the units button is pressed.
 */

/**
 * What the picked ride needs drawn.
 *
 * @typedef {Object} PickedRide
 * @property {Track}                   track           Parsed track.
 * @property {RideAnalysis}            ride            Profile, gradients and bands.
 * @property {boolean}                 showGradient    Whether gradient display starts on.
 * @property {(index: number) => void} onTrackPosition Two-way hover.
 */

/**
 * A Trip overview map.
 *
 * @typedef {Object} OverviewMap
 * @property {(index: number, picked: PickedRide) => ViewerMap} pick     Shows one ride in full, the others fainter; returns the map as that ride's panel sees it.
 * @property {() => void}                                       showAll  Shows every ride again.
 * @property {(unit: 'km'|'mi') => void}                        setUnits Shows distances in another unit.
 */

/**
 * Creates a Trip overview map: every ride in its own colour and numbered,
 * the trip's start and finish, and the picked ride drawn in full
 * (trip overview design note, sections 2 and 4).
 *
 * @param {HTMLElement}        host    Element to draw the map into.
 * @param {HTMLElement}        root    The whole overview (made full screen).
 * @param {OverviewMapOptions} options Map options.
 * @return {OverviewMap} The map.
 * @throws {Error} If Leaflet cannot create the map in its host element.
 */
export function createOverviewMap( host, root, options ) {
	const { config, rides, onPick } = options;
	const { settings, strings } = config;
	let unit = settings.distanceUnit;
	/** @type {{index: number, layer: RideLayer}|null} */
	let picked = null;
	/** Fits the picked ride (or its section), or the whole trip. */
	const fit = () =>
		map.fitBounds(
			picked ? picked.layer.view() : tripBounds,
			fitOptions( map )
		);
	const base = createBaseMap( host, root, config, {
		onReset: () => fit(),
		onUnitsToggle: options.onUnitsToggle,
	} );
	const { map } = base;
	/** @type {L.LatLng[]} */
	const tripPoints = [];
	/** @type {Array<L.LayerGroup|null>} */
	const lines = rides.map( ( ride, index ) => {
		if ( ! ride ) {
			return null;
		}

		const slot = `spr-routes-ride--${ colourSlot( index ) }`;
		const group = L.layerGroup();
		/**
		 * Picks this ride, and keeps the click from reaching the map below.
		 *
		 * @param {L.LeafletEvent} event Leaflet's click event.
		 */
		const pick = ( event ) => {
			L.DomEvent.stopPropagation( event );
			onPick( index );
		};

		// Thinned while the whole trip is shown (design note, section 4).
		for ( const segment of thinSegments(
			ride.track.segments,
			OVERVIEW_POINTS
		) ) {
			const latLngs = segment.map( ( point ) =>
				L.latLng( point.lat, point.lon )
			);

			for ( const latLng of latLngs ) {
				tripPoints.push( latLng );
			}

			L.polyline( latLngs, {
				weight: settings.width,
				className: `spr-routes-overview-line spr-routes-ride-line ${ slot }`,
			} )
				.on( 'click', pick )
				.addTo( group );
		}

		// The ride's number at its start; the list holds the same number, so
		// colour is never the only cue (WCAG 1.4.1).
		const start = ride.profile.points[ 0 ];

		if ( start ) {
			const label = document.createElement( 'span' );
			const name = fill( strings.rideNumber ?? '{number}', {
				number: String( index + 1 ),
			} );

			label.textContent = String( index + 1 );
			// Up and to the right of the start, so the trip's start marker
			// stays visible; kept on the map while its ride is picked.
			L.marker( [ start.lat, start.lon ], {
				icon: L.divIcon( {
					className: `spr-routes-ride-label ${ slot }`,
					html: label,
					iconSize: [ 22, 22 ],
					iconAnchor: [ -4, 26 ],
				} ),
				title: name,
				keyboard: false,
				zIndexOffset: 1000,
			} )
				.on( 'click', pick )
				.addTo( map );
		}

		return group.addTo( map );
	} );
	const tripBounds = L.latLngBounds( tripPoints );
	const ends = tripEnds( rides.map( ( ride ) => ride?.profile ?? null ) );

	// The trip's start and finish, not each ride's (design note, section 2).
	if ( ends ) {
		addMarker(
			map,
			settings.markers,
			[ ends.start.lat, ends.start.lon ],
			'start',
			strings.start ?? 'Start'
		);
		addMarker(
			map,
			settings.markers,
			[ ends.finish.lat, ends.finish.lon ],
			'finish',
			strings.finish ?? 'Finish'
		);
	}

	fit();
	firstFitAgain( map, () => tripBounds );

	/** Takes the picked ride off the map and shows its line again. */
	const unpick = () => {
		if ( picked ) {
			picked.layer.remove();
			lines[ picked.index ]?.addTo( map );
			picked = null;
		}

		host.classList.remove( 'spr-routes-overview__map--picked' );
	};

	return {
		pick: ( index, { track, ride, showGradient, onTrackPosition } ) => {
			unpick();
			// Its own line goes, so clicks near it reach the map for two-way hover.
			lines[ index ]?.remove();
			host.classList.add( 'spr-routes-overview__map--picked' );

			const layer = drawRide(
				map,
				host,
				{
					track,
					config,
					profile: ride.profile,
					gradients: ride.gradients,
					bands: ride.bands,
					showGradient,
					onTrackPosition,
					colourClass: `spr-routes-ride--${ colourSlot( index ) }`,
					ends: false,
				},
				unit
			);

			picked = { index, layer };
			fit();

			return {
				setGradient: layer.setGradient,
				showSection: ( section ) => {
					layer.showSection( section );
					fit();
				},
				// The overview owns the units, so its panel never switches them.
				setUnits: () => {},
				showPosition: layer.showPosition,
			};
		},
		showAll: () => {
			unpick();
			fit();
		},
		setUnits: ( next ) => {
			unit = next;
			base.setUnits( unit );
			picked?.layer.setUnits( unit );
		},
	};
}
