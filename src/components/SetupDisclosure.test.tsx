// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SetupDisclosure } from "./SetupDisclosure";

afterEach(cleanup);

function renderDisclosure(configured: boolean) {
	return render(
		<SetupDisclosure configured={configured} label="Connect Jellyfin">
			{(cancel) => (
				<form>
					<input aria-label="Server URL" />
					{cancel ? (
						<button type="button" onClick={cancel}>
							Cancel
						</button>
					) : null}
				</form>
			)}
		</SetupDisclosure>,
	);
}

describe("SetupDisclosure", () => {
	it("shows a button instead of an empty form until it is opened", () => {
		const view = renderDisclosure(false);
		expect(view.queryByLabelText("Server URL")).toBeNull();
		// Nothing moves focus on its own when the page opens.
		expect(document.activeElement).toBe(document.body);

		fireEvent.click(view.getByRole("button", { name: "Connect Jellyfin" }));
		expect(document.activeElement).toBe(view.getByLabelText("Server URL"));
	});

	it("folds back with focus on the button when cancelled", () => {
		const view = renderDisclosure(false);
		fireEvent.click(view.getByRole("button", { name: "Connect Jellyfin" }));
		fireEvent.click(view.getByRole("button", { name: "Cancel" }));

		expect(view.queryByLabelText("Server URL")).toBeNull();
		expect(document.activeElement).toBe(view.getByRole("button", { name: "Connect Jellyfin" }));
	});

	it("shows the form, without a cancel, once it is set up", () => {
		const view = renderDisclosure(true);
		expect(view.getByLabelText("Server URL")).toBeTruthy();
		expect(view.queryByRole("button", { name: "Connect Jellyfin" })).toBeNull();
		expect(view.queryByRole("button", { name: "Cancel" })).toBeNull();
	});
});
