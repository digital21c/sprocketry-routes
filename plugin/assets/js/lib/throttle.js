/**
 * Running a task at most once per animation frame.
 *
 * @module lib/throttle
 */

/**
 * A task limited to one run per frame.
 *
 * @template T
 * @typedef {Object} FrameThrottle
 * @property {(value: T) => void} run  Asks for a run with this value; the latest value asked for wins.
 * @property {() => void}         stop Drops any queued run and refuses later ones.
 */

/**
 * Limits a task to one run per frame, however often it is asked for, such
 * as on every mouse movement. Once stopped, a run already queued for the
 * next frame does nothing, so a ride taken off the map can't move the
 * position dot afterwards (security review SR-34).
 *
 * @template T
 * @param {(value: T) => void}                task       The task.
 * @param {(callback: () => void) => unknown} [schedule] Queues a callback for the next frame.
 * @return {FrameThrottle<T>} The limited task.
 */
export function frameThrottle(
	task,
	schedule = ( callback ) => requestAnimationFrame( callback )
) {
	let pending = false;
	let stopped = false;
	/** @type {T} */
	let latest;

	return {
		run: ( value ) => {
			latest = value;

			if ( pending || stopped ) {
				return;
			}

			pending = true;
			schedule( () => {
				pending = false;

				if ( ! stopped ) {
					task( latest );
				}
			} );
		},
		stop: () => {
			stopped = true;
		},
	};
}
