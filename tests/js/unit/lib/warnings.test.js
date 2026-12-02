/**
 * Unit tests for lib/warnings.js.
 */

import { describe, expect, it } from 'vitest';

import { warningMessages } from '../../../../plugin/assets/js/lib/warnings.js';
import { STRINGS } from '../../helpers/viewer.js';

describe( 'warningMessages', () => {
	it( 'words every kind of warning as the post notices do', () => {
		expect(
			warningMessages(
				[
					{ kind: 'elevation', distance: 1050 },
					{ kind: 'timeBackward', distance: 2000 },
					{ kind: 'timeFuture', distance: 0 },
					{ kind: 'speed', distance: 12345, speed: 801.4 },
					{ kind: 'jump', distance: 5000, jump: 5123.6 },
					{ kind: 'emptySegment', count: 2 },
					{ kind: 'timeMissing', count: 1234 },
				],
				STRINGS
			)
		).toEqual( [
			'Implausible elevation at 1.1 km.',
			'Timestamps go backwards at 2.0 km.',
			'Timestamp in the future at 0.0 km.',
			'Implausible speed of 801 km/h at 12.3 km (possible GPS glitch).',
			'Jump of 5,124 m between consecutive points at 5.0 km.',
			'2 empty track segment(s) were ignored.',
			'1,234 point(s) have missing or unreadable timestamps.',
		] );
	} );

	it( 'falls back to the template name when a translation is missing', () => {
		expect( warningMessages( [ { kind: 'elevation' } ], {} ) ).toEqual( [
			'warnElevation',
		] );
	} );
} );
