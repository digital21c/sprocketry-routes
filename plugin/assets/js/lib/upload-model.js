/**
 * The upload page's model: everything shown in the before/after preview and
 * whether saving is allowed, calculated from the file text and the options
 * (upload release design note, section 2A). Pure, so it is fully unit-tested;
 * the admin page only displays it.
 *
 * @module lib/upload-model
 */

import { checkRoute } from './checks.js';
import { GpxError, parseGpx } from './gpx.js';
import { byteLength, serializeGpx } from './gpx-write.js';
import { fileNameProblem, trackNameProblem } from './names.js';
import { buildProfile } from './profile.js';
import { isValidTolerance, reduceTrack, verifyReduction } from './reduce.js';

/** @typedef {import('./gpx.js').Track} Track */
/** @typedef {import('./profile.js').Profile} Profile */
/** @typedef {import('./checks.js').Warning} Warning */
/** @typedef {import('./reduce.js').Verification} Verification */
/** @typedef {import('./reduce.js').Tolerances} Tolerances */

/** Limits approved in the design note (section 3). */
export const LIMITS = Object.freeze( {
	/** Largest upload, in bytes (20 MB). */
	maxBytes: 20 * 1024 * 1024,
	/** Most points in an uploaded file. */
	maxPoints: 200000,
	/** Distance change above which a warning must be acknowledged, as a fraction. */
	distanceWarning: 0.02,
	/** Elevation-gain change above which a warning must be acknowledged, as a fraction. */
	gainWarning: 0.1,
} );

/**
 * Why a file cannot be used at all.
 *
 * @typedef {Object} FileProblem
 * @property {'too-large'|'too-many-points'|'zero-distance'|'malformed'|'not-gpx'|'bad-coordinate'|'too-few-points'} code    What is wrong.
 * @property {string}                                                                                                detail  Technical detail (e.g. which point).
 * @property {unknown}                                                                                               [error] The reading error, for a translated explanation (code review CR-13).
 */

/**
 * Figures for one version of the track.
 *
 * @typedef {Object} Figures
 * @property {number}      points   Number of points.
 * @property {number}      bytes    File size in bytes.
 * @property {number}      distance Distance in metres.
 * @property {number}      gain     Elevation gain in metres.
 * @property {number}      loss     Elevation loss in metres.
 * @property {number|null} duration Duration in milliseconds, or null.
 */

/**
 * A warning that must be acknowledged before saving.
 *
 * @typedef {Object} UploadWarning
 * @property {string}                               id       Stable identifier, used to record the acknowledgement.
 * @property {'distanceChange'|'gainChange'|'data'} type     Kind of warning.
 * @property {number}                               [change] Fractional change, for change warnings.
 * @property {Warning}                              [data]   The data warning, for data warnings.
 */

/**
 * Options chosen on the form.
 *
 * @typedef {Object} UploadOptions
 * @property {string}      fileName         File name to save as.
 * @property {string}      trackName        Track name to write into the file.
 * @property {Tolerances}  tolerances       Reduction tolerances.
 * @property {boolean}     exists           A file of that name already exists in the chosen category.
 * @property {boolean}     replaceConfirmed The editor confirmed replacing it.
 * @property {Set<string>} acknowledged     IDs of acknowledged warnings.
 */

/**
 * Everything the preview shows.
 *
 * @typedef {Object} Analysis
 * @property {Track}           original        Track as uploaded.
 * @property {Profile}         originalProfile Profile of the original.
 * @property {Track}           reduced         Track after reduction.
 * @property {Profile}         reducedProfile  Profile of the reduced track.
 * @property {string}          gpx             The GPX text that would be saved.
 * @property {Figures}         before          Figures for the original.
 * @property {Figures}         after           Figures for the reduced track.
 * @property {Verification}    verification    Reduction checks.
 * @property {UploadWarning[]} warnings        Warnings needing acknowledgement.
 * @property {boolean}         removeTimes     Whether the saved file leaves out every timestamp.
 * @property {boolean}         hasTimes        Whether the uploaded file has any timestamp.
 */

/**
 * Reads a file and checks it can be used at all.
 *
 * @param {string}                                text     File contents.
 * @param {number}                                bytes    File size in bytes.
 * @param {{maxBytes: number, maxPoints: number}} [limits] Size limits (tests use smaller ones).
 * @return {{track: Track} | {problem: FileProblem}} The track, or why it cannot be used.
 */
export function readUpload( text, bytes, limits = LIMITS ) {
	if ( bytes > limits.maxBytes ) {
		return { problem: { code: 'too-large', detail: String( bytes ) } };
	}

	/** @type {Track} */
	let track;

	try {
		track = parseGpx( text, { keepText: true } );
	} catch ( error ) {
		if ( error instanceof GpxError ) {
			return {
				problem: { code: error.code, detail: error.message, error },
			};
		}

		throw error;
	}

	const points = track.segments.reduce(
		( total, segment ) => total + segment.length,
		0
	);

	if ( points > limits.maxPoints ) {
		return {
			problem: { code: 'too-many-points', detail: String( points ) },
		};
	}

	if ( buildProfile( track ).totals.distance === 0 ) {
		return { problem: { code: 'zero-distance', detail: '' } };
	}

	return { track };
}

/**
 * Figures for one version of the track.
 *
 * @param {Profile} profile Profile.
 * @param {number}  bytes   File size in bytes.
 * @return {Figures} Figures.
 */
function figures( profile, bytes ) {
	return {
		points: profile.points.length,
		bytes,
		distance: profile.totals.distance,
		gain: profile.totals.gain,
		loss: profile.totals.loss,
		duration: profile.totals.duration,
	};
}

/**
 * Fractional change from one value to another.
 *
 * @param {number} before Original value.
 * @param {number} after  New value.
 * @return {number} Change as a fraction (e.g. −0.004 for −0.4 %); 0 when the original is 0.
 */
export function change( before, after ) {
	return before === 0 ? 0 : ( after - before ) / before;
}

/**
 * Whether any point of a track has a timestamp.
 *
 * @param {Track} track Track.
 * @return {boolean} True if at least one point has a time.
 */
export function hasTimes( track ) {
	return track.segments.some( ( segment ) =>
		segment.some( ( point ) => point.time !== null )
	);
}

/**
 * A copy of a track with every timestamp removed (timestamp removal design
 * note). Positions, elevations, their original text, names and waypoints
 * are unchanged; waypoints never carry times.
 *
 * @param {Track} track Track.
 * @return {Track} The track without times.
 */
export function withoutTimes( track ) {
	return {
		...track,
		segments: track.segments.map( ( segment ) =>
			segment.map( ( point ) => ( {
				...point,
				time: null,
				...( point.text
					? { text: { ...point.text, time: null } }
					: {} ),
			} ) )
		),
	};
}

/**
 * A stable id for a data warning, so an acknowledgement stays with the
 * warning it was given for when the list changes (e.g. when timestamps are
 * removed and time-only warnings disappear).
 *
 * @param {Warning}     warning Warning.
 * @param {Set<string>} used    Ids already given, to keep each one unique.
 * @return {string} Id.
 */
function dataWarningId( warning, used ) {
	const base = `data-${ warning.kind }-${ Math.round(
		warning.distance ?? 0
	) }-${ warning.count ?? 0 }`;
	let id = base;

	for ( let n = 2; used.has( id ); n++ ) {
		id = `${ base }-${ n }`;
	}

	used.add( id );

	return id;
}

/**
 * Reduces a track and works out everything the preview shows.
 *
 * When timestamps are removed, the reduced track and the data checks use the
 * track as it will be saved, so time-only warnings disappear and long gaps
 * are judged by distance; the "before" figures still describe the upload.
 *
 * @param {Track}      original      Track as uploaded.
 * @param {number}     bytes         Size of the uploaded file in bytes.
 * @param {Tolerances} tolerances    Reduction tolerances (must be valid).
 * @param {string}     trackName     Track name to write.
 * @param {number}     now           Current time in milliseconds, for the data checks.
 * @param {boolean}    [removeTimes] Leave every timestamp out of the saved file.
 * @return {Analysis} The analysis.
 */
export function analyse(
	original,
	bytes,
	tolerances,
	trackName,
	now,
	removeTimes = false
) {
	const source = removeTimes ? withoutTimes( original ) : original;
	const { track: reduced, kept } = reduceTrack( source, tolerances );
	const originalProfile = buildProfile( original );
	const reducedProfile = buildProfile( reduced );
	const gpx = serializeGpx( reduced, trackName );
	const before = figures( originalProfile, bytes );
	const after = figures( reducedProfile, byteLength( gpx ) );

	/** @type {UploadWarning[]} */
	const warnings = [];
	const distanceChange = change( before.distance, after.distance );
	const gainChange = change( before.gain, after.gain );

	if ( Math.abs( distanceChange ) > LIMITS.distanceWarning ) {
		warnings.push( {
			id: 'distance',
			type: 'distanceChange',
			change: distanceChange,
		} );
	}

	if ( Math.abs( gainChange ) > LIMITS.gainWarning ) {
		warnings.push( { id: 'gain', type: 'gainChange', change: gainChange } );
	}

	const checked = removeTimes ? buildProfile( source ) : originalProfile;
	/** @type {Set<string>} */
	const used = new Set();

	checkRoute( checked.points, original.emptySegments, now ).forEach(
		( warning ) => {
			warnings.push( {
				id: dataWarningId( warning, used ),
				type: 'data',
				data: warning,
			} );
		}
	);

	return {
		original,
		originalProfile,
		reduced,
		reducedProfile,
		gpx,
		before,
		after,
		verification: verifyReduction( original, kept, tolerances ),
		warnings,
		removeTimes,
		hasTimes: hasTimes( original ),
	};
}

/**
 * Why saving is not allowed yet.
 *
 * @typedef {'tolerance'|'file-name'|'track-name'|'verification'|'warnings'|'replace'} Blocker
 */

/**
 * Lists what stops the file being saved.
 *
 * @param {Analysis}      analysis Analysis.
 * @param {UploadOptions} options  Form options.
 * @return {Blocker[]} Blockers; empty when saving is allowed.
 */
export function saveBlockers( analysis, options ) {
	/** @type {Blocker[]} */
	const blockers = [];

	if (
		! isValidTolerance( options.tolerances.lateral ) ||
		! isValidTolerance( options.tolerances.elevation )
	) {
		blockers.push( 'tolerance' );
	}

	if ( fileNameProblem( options.fileName ) !== null ) {
		blockers.push( 'file-name' );
	}

	if ( trackNameProblem( options.trackName ) !== null ) {
		blockers.push( 'track-name' );
	}

	if ( ! analysis.verification.ok ) {
		blockers.push( 'verification' );
	}

	if (
		analysis.warnings.some(
			( warning ) => ! options.acknowledged.has( warning.id )
		)
	) {
		blockers.push( 'warnings' );
	}

	if ( options.exists && ! options.replaceConfirmed ) {
		blockers.push( 'replace' );
	}

	return blockers;
}
