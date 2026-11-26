/**
 * Build the card list both seats share: the pinned Sessions in stored order,
 * then every other Session newest first, cut into the day-range buckets the
 * shipped chat list uses (今天 / 昨天 / 近 7 天 / 近 30 天 / 更早).
 *
 * Everything here is display-only. The card list never changes a Session's
 * native Workspace membership.
 */
/** Bucket ids in display order; each maps to a `bucket.<id>` locale entry. */
const BUCKETS = ['today', 'yesterday', 'week', 'month', 'older'];

/** One day in milliseconds. */
const DAY = 24 * 60 * 60 * 1000;

/**
 * Fold a reminder delivery and any running subagent descendant into a row. The
 * shipped catalog stamps `updatedAt` from user-sourced prompts only, so a
 * Session woken by a scheduled task keeps the time of its last human message
 * and sinks under every newer Session; the delivery time is that Session's real
 * activity time. A copy keeps the catalog object itself untouched for the
 * shipped tree.
 * @param row - catalog summary.
 * @param activityAt - Session id to latest reminder delivery in milliseconds.
 * @param childRunning - whether a subagent descendant is currently running.
 * @returns the row, or a copy carrying the later time / running state.
 */
function withActivity(row, activityAt, childRunning) {
	const delivered = activityAt instanceof Map ? activityAt.get(row.id) : undefined;
	const nextUpdatedAt = typeof delivered === 'number' && delivered > (row.updatedAt ?? 0) ? delivered : undefined;
	const nextRunning = childRunning === true && row.running !== true ? true : undefined;
	if (nextUpdatedAt === undefined && nextRunning === undefined) return row;
	return {
		...row,
		...(nextUpdatedAt === undefined ? {} : { updatedAt: nextUpdatedAt }),
		...(nextRunning === undefined ? {} : { running: true }),
	};
}

/**
 * Resolve a subagent row to its owning top-level Session in `catalog.byId`.
 * @param catalog - session catalog snapshot.
 * @param row - starting catalog summary.
 * @returns the root non-subagent summary, or `row` when no parent is present.
 */
function rootSessionOf(catalog, row) {
	let cursor = row;
	const seen = new Set();
	while (cursor?.origin === 'subagent' && typeof cursor.parentId === 'string' && !seen.has(cursor.id)) {
		seen.add(cursor.id);
		cursor = catalog.byId[cursor.parentId];
	}
	return cursor ?? row;
}

/**
 * Catalog rows worth drawing, newest first.
 * @param options - `{ catalog, archivedIds, goneIds, showArchived, activityAt }`.
 * @returns the rows, the archived and gone Sets, and the current Session id.
 */
export function selectRows(options) {
	const { catalog, archivedIds, goneIds, showArchived, activityAt } = options;
	const archived = new Set(archivedIds);
	const gone = new Set(goneIds);
	// The Session the main view retains is the current one; its card keeps a
	// permanent highlight so it can be found again after switching away. When a
	// subagent is open in the main view, highlight its owning root Session.
	let currentId;
	const runningParents = new Set();
	for (const row of Object.values(catalog.byId)) {
		if (row === undefined) continue;
		if (currentId === undefined && (row.retainedBy?.mainView ?? 0) > 0) {
			currentId = rootSessionOf(catalog, row).id;
		}
		if (row.origin === 'subagent' && row.running === true) {
			const root = rootSessionOf(catalog, row);
			if (root.origin !== 'subagent') runningParents.add(root.id);
		}
	}
	const rows = [];
	for (const id of catalog.ids) {
		const row = catalog.byId[id];
		if (row === undefined) continue;
		// Subagent children belong to their parent conversation; the shipped
		// sidebar hides every summary carrying `origin: 'subagent'`.
		if (row.origin === 'subagent') continue;
		// A blank Session is the focused New Session placeholder: the shipped
		// sidebar draws that one row and keeps every other blank Session out of
		// history until its first turn gives it a title.
		if (row.blank === true && id !== currentId) continue;
		if (gone.has(id)) continue;
		if (archived.has(id) && showArchived !== true) continue;
		rows.push(withActivity(row, activityAt, runningParents.has(id)));
	}
	rows.sort((left, right) => right.updatedAt - left.updatedAt);
	return { rows, archived, gone, currentId };
}

/**
 * @param ms - timestamp in milliseconds.
 * @returns the local midnight before it.
 */
function startOfDay(ms) {
	const date = new Date(ms);
	date.setHours(0, 0, 0, 0);
	return date.getTime();
}

/**
 * Which day-range bucket a Session belongs to.
 * @param updatedAt - Session timestamp in milliseconds.
 * @param now - reference time in milliseconds.
 * @returns the bucket id.
 */
export function bucketOf(updatedAt, now) {
	const today = startOfDay(now);
	const at = typeof updatedAt === 'number' ? updatedAt : 0;
	if (at >= today) return 'today';
	if (at >= today - DAY) return 'yesterday';
	if (at >= today - 7 * DAY) return 'week';
	if (at >= today - 30 * DAY) return 'month';
	return 'older';
}

/**
 * Draw the card list.
 * @param options - `{ rows, pinnedIds, needle, matches, now, t }`.
 * @returns `{ pinned, groups, visibleRows, selectable }`.
 */
export function buildCardList(options) {
	const { rows, pinnedIds, needle, matches, now, t } = options;
	const visible = needle === '' ? rows : rows.filter(matches);
	const pins = Array.isArray(pinnedIds) ? pinnedIds : [];
	const pinnedSet = new Set(pins);
	const pinned = [];
	const rest = [];
	for (const row of visible) {
		if (pinnedSet.has(row.id)) pinned.push(row);
		else rest.push(row);
	}
	const rank = new Map(pins.map((id, index) => [id, index]));
	pinned.sort((left, right) => (rank.get(left.id) ?? 0) - (rank.get(right.id) ?? 0));
	rest.sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0));

	const groups = [];
	let current = null;
	for (const row of rest) {
		const key = bucketOf(row.updatedAt, now);
		if (current === null || current.key !== key) {
			current = { key, label: t(`bucket.${key}`), rows: [] };
			groups.push(current);
		}
		current.rows.push(row);
	}
	// Keep the declared order even when a bucket has no row.
	groups.sort((left, right) => BUCKETS.indexOf(left.key) - BUCKETS.indexOf(right.key));

	const visibleRows = [...pinned, ...rest];
	return {
		pinned,
		groups,
		visibleRows,
		selectable: visibleRows.filter((row) => !row.running),
	};
}
