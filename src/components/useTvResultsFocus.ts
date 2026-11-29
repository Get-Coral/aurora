import { type RefObject, useEffect, useRef, useState } from "react";
import { useTvMode } from "../lib/tv-mode";
import { focusTvElement, isInTvHeader } from "../lib/tv-spatial-navigation";

/**
 * On a TV, once the results of a submitted search are there, focus moves to
 * them (`findTarget`: the top result's Play, else the first result), so the
 * remote doesn't start on the header's search button the search came from.
 *
 * It happens once per query, and only from where a search is typed: the
 * header, the page's own field after Enter (`submit`), or nowhere. It never
 * pulls the viewer out of the results, nor out of the field while typing.
 */
export function useTvResultsFocus({
	query,
	ready,
	field,
	findTarget,
}: {
	/** The query the results are for. */
	query: string;
	/** The results for `query` are in, and match what's in the field. */
	ready: boolean;
	field: RefObject<HTMLInputElement | null>;
	findTarget: () => HTMLElement | null | undefined;
}) {
	const { tvMode } = useTvMode();
	const focusedFor = useRef<string | null>(null);
	const [submitted, setSubmitted] = useState(0);
	const find = useRef(findTarget);
	find.current = findTarget;

	// `submitted` asks for another look after Enter.
	useEffect(() => {
		if (!tvMode || !ready || !query || focusedFor.current === query) return;
		const active = document.activeElement;
		const input = field.current;
		// Still typing: Enter submits.
		if (input && active === input && !input.readOnly) return;
		focusedFor.current = query;
		const fromSearch =
			!(active instanceof HTMLElement) ||
			active === document.body ||
			!active.isConnected ||
			active === input ||
			isInTvHeader(active);
		if (!fromSearch) return;
		const target = find.current();
		if (target) focusTvElement(target);
	}, [tvMode, ready, query, submitted, field]);

	/** Enter in the page's own field: close the keyboard and go to the results. */
	return function submit() {
		if (!tvMode) return;
		focusedFor.current = null;
		field.current?.blur();
		setSubmitted((count) => count + 1);
	};
}
