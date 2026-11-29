import { vi } from 'vitest';

/** Spies on the object URL and link click that a file download makes. */
export function spyDownload() {
	const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:1');
	const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
	const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
	return {
		click,
		revokeObjectURL,
		text: () => (createObjectURL.mock.calls[0][0] as Blob).text(),
		link: () => click.mock.contexts[0] as HTMLAnchorElement,
	};
}
