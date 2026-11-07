/**
 * The plugin's glyph in the settings navigation.
 *
 * Mounted by `settings.section.icon`, keyed by the same id as the section
 * itself (`session-admin`). The shell owns the nav button, label and width;
 * the mark is the small tree the section is about.
 */
import { h } from '../react.js';

/**
 * @param props - icon seat props.
 * @param props.size - requested square edge in pixels.
 * @returns the nav glyph.
 */
export function SessionAdminNavIcon({ size }) {
	return h(
		'svg',
		{
			viewBox: '0 0 16 16',
			width: size,
			height: size,
			fill: 'currentColor',
			xmlns: 'http://www.w3.org/2000/svg',
			'aria-hidden': 'true',
		},
		h('rect', { x: 2, y: 3, width: 1.5, height: 10, rx: 0.75 }),
		h('rect', { x: 3, y: 5.25, width: 6, height: 1.5, rx: 0.75 }),
		h('rect', { x: 3, y: 9.25, width: 8.5, height: 1.5, rx: 0.75 }),
		h('rect', { x: 8.5, y: 3.5, width: 5.5, height: 4.5, rx: 1 }),
		h('rect', { x: 11, y: 7.5, width: 3, height: 3.5, rx: 1 }),
	);
}
