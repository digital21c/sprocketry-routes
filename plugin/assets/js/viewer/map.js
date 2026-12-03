/**
 * Leaflet map for one viewer: track, markers, controls, scroll handling and
 * the position dot linked to the chart.
 *
 * This is the only module that talks to Leaflet (the global `L` from the
 * vendored leaflet.js). It is thin glue, tested end to end rather than in
 * unit tests (see vitest.config.js).
 *
 * @module viewer/map
 */

/** @typedef {import('../lib/gpx.js').Track} Track */
/** @typedef {import('../lib/config.js').ViewerConfig} ViewerConfig */
/** @typedef {import('../lib/gradient.js').Gradients} Gradients */
/** @typedef {import('../lib/gradient.js').BandScale} BandScale */
/** @typedef {import('../lib/zoom.js').Section} Section */

import { bandRuns } from '../lib/gradient.js';
import { METRES_PER_MILE, fill } from '../lib/format.js';
import { escapeHtml } from '../lib/html.js';
import { sectionPieces } from '../lib/zoom.js';
import {
	directionArrows,
	distanceMarkers,
	markerSpacing,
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
 * Creates the Leaflet map for a viewer.
 *
 * @param {HTMLElement} host    Element to draw the map into.
 * @param {HTMLElement} root    The whole viewer (made full screen).
 * @param {MapOptions}  options Map options.
 * @return {ViewerMap} The map.
 * @throws {Error} If Leaflet cannot create the map in its host element.
 */
export function createLeafletMap(
	host,
	root,
	{
		track,
		config,
		profile,
		gradients,
		bands,
		showGradient = false,
		onTrackPosition,
		onUnitsToggle,
	}
) {
	const { settings, strings } = config;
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
			color: settings.color,
			weight: settings.width,
			interactive: false,
			className: 'spr-routes-track-base',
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
			 * The piece's positions for some of its points, with its exact
			 * start and end added where they belong.
			 *
			 * @param {number[]} indices Points of the piece.
			 * @param {boolean}  first   Whether to start at the piece's start.
			 * @param {boolean}  last    Whether to end at the piece's end.
			 * @return {L.LatLng[]} Positions.
			 */
			const line = ( indices, first, last ) => {
				const positions = indices.map( ( index ) => {
					const point = /** @type {{lat: number, lon: number}} */ (
						profile.points[ index ]
					);

					return L.latLng( point.lat, point.lon );
				} );

				if ( first ) {
					positions.unshift(
						L.latLng( piece.start.lat, piece.start.lon )
					);
				}

				if ( last ) {
					positions.push( L.latLng( piece.end.lat, piece.end.lon ) );
				}

				return positions;
			};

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
					color: settings.color,
					weight: settings.width,
					interactive: false,
					className: 'spr-routes-track-section',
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

	/** Fits the section shown, or the whole track, in view. */
	const fit = () =>
		map.fitBounds( sectionBounds ?? bounds, { padding: [ 16, 16 ] } );

	fit();

	/**
	 * Adds a marker with an accessible name.
	 *
	 * @param {L.LatLngExpression} at   Position.
	 * @param {string}             kind CSS modifier: start, finish or waypoint.
	 * @param {string}             name Accessible name.
	 * @return {L.Marker} The marker.
	 */
	const addMarker = ( at, kind, name ) =>
		L.marker( at, {
			icon:
				settings.markers === 'pins'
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
		} ).addTo( map );

	const first = allPoints[ 0 ];
	const last = allPoints[ allPoints.length - 1 ];

	if ( first && last ) {
		addMarker( first, 'start', strings.start ?? 'Start' );
		addMarker( last, 'finish', strings.finish ?? 'Finish' );
	}

	for ( const waypoint of track.waypoints ) {
		const name = waypoint.name || ( strings.waypoint ?? 'Waypoint' );
		// The popup is a text node, so names from the file are never read as HTML.
		const content = document.createElement( 'span' );

		content.textContent = name;
		addMarker( [ waypoint.lat, waypoint.lon ], 'waypoint', name ).bindPopup(
			content
		);
	}

	// Reset view.
	buttonControl(
		'topleft',
		strings.resetView ?? 'Reset map view',
		'reset',
		fit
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

		const centre = map.getCenter();
		const metresPerPixel =
			( 40075016.686 * Math.cos( ( centre.lat * Math.PI ) / 180 ) ) /
			2 ** ( map.getZoom() + 8 );
		const visible = map.getBounds().pad( 0.2 );
		const unitMetres = unit === 'km' ? 1000 : METRES_PER_MILE;
		// Places arrows must keep clear of: the start, the finish and every marker shown.
		const ends = [
			profile.points[ 0 ],
			profile.points[ profile.points.length - 1 ],
		].flatMap( ( point ) =>
			point ? [ map.latLngToLayerPoint( [ point.lat, point.lon ] ) ] : []
		);
		/** @type {L.Point[]} */
		const taken = [ ...ends ];

		if ( settings.distanceMarkers ) {
			for ( const marker of distanceMarkers(
				profile.points,
				markerSpacing( metresPerPixel, unitMetres )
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
				metresPerPixel * ARROW_PIXELS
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
	drawMarks();

	// Two-way hover: the pointer (or a tap) near the track moves the chart.
	if ( profile && onTrackPosition ) {
		const segments = profile.points.map( ( point ) => point.segment );
		/** @type {Array<{x: number, y: number}> | null} */
		let pixels = null;
		let pending = false;

		map.on( 'zoomend viewreset', () => {
			pixels = null;
		} );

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

		map.on( 'mousemove', ( event ) => {
			if ( pending ) {
				return;
			}

			// At most once per frame, however fast the mouse moves.
			pending = true;
			requestAnimationFrame( () => {
				pending = false;
				report( event.layerPoint, HOVER_PIXELS );
			} );
		} );
		map.on( 'click', ( event ) => report( event.layerPoint, TAP_PIXELS ) );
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
		setGradient: showTrack,
		showSection: ( section ) => {
			shownSection = section;
			drawSection();
			fit();
		},
		setUnits: ( next ) => {
			unit = next;
			unitsButton?.setAttribute(
				'aria-pressed',
				String( unit === 'mi' )
			);
			showScale();
			drawMarks();
		},
		showPosition: ( point ) => {
			const at = L.latLng( point.lat, point.lon );

			if ( dot ) {
				dot.setLatLng( at );
				return;
			}

			dot = L.circleMarker( at, {
				radius: 7,
				color: '#ffffff',
				weight: 3,
				fillColor: settings.color,
				fillOpacity: 1,
				interactive: false,
				className: 'spr-routes-position',
			} ).addTo( map );
		},
	};
}
