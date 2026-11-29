import { Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Something that isn't set up yet shows a button that opens its form, not an
 * empty form: someone who only uses IPTV shouldn't have to step past a
 * Jellyfin login on every visit. Once it is set up the form shows as usual.
 *
 * Opening the form puts focus on its first field (on a TV the keyboard stays
 * down until OK); cancelling puts it back on the button, so a remote is never
 * left with nothing focused. `children` gets a cancel callback only while the
 * thing is not set up: a saved setting has nothing to fold back into.
 */
export function SetupDisclosure({
	configured,
	label,
	children,
}: {
	configured: boolean;
	label: string;
	children: (cancel?: () => void) => ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const formRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const toggledRef = useRef(false);
	const expanded = configured || open;

	useEffect(() => {
		if (!toggledRef.current) return;
		toggledRef.current = false;
		if (expanded) {
			formRef.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus();
		} else {
			buttonRef.current?.focus();
		}
	}, [expanded]);

	function toggle(next: boolean) {
		toggledRef.current = true;
		setOpen(next);
	}

	if (expanded) {
		return (
			<div ref={formRef} style={{ display: "contents" }}>
				{children(configured ? undefined : () => toggle(false))}
			</div>
		);
	}

	return (
		<button
			ref={buttonRef}
			type="button"
			className="secondary-action"
			style={{ alignSelf: "flex-start" }}
			onClick={() => toggle(true)}
		>
			<Plus size={16} aria-hidden="true" /> {label}
		</button>
	);
}
