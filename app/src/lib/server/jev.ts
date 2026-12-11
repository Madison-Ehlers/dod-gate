// Client for the JEV decisions API (TypeSafe Jev). See docs/architecture/05-jev.md.

import type { JevQuestion } from '$lib/jev-types';

export type JevAnswer = {
	noul?: number;
	choice?: string;
	score?: number;
	confidence?: number;
	probabilities?: Record<string, number> | number[];
	legend?: unknown;
};

export type JevRequest = {
	model: string;
	state: unknown;
	questions: Record<string, JevQuestion>;
};

export type JevResponse = {
	model: string;
	answers: Record<string, JevAnswer>;
	usage?: { input_tokens?: number; output_tokens?: number };
};

export type JevCaller = (request: JevRequest) => Promise<JevResponse>;

export class JevError extends Error {
	constructor(
		message: string,
		readonly status?: number
	) {
		super(message);
	}
}

const RETRYABLE = new Set([429, 529, 503]);

export function createJevClient(opts: {
	apiKey?: string;
	baseUrl: string;
	/** Endpoint under baseUrl. TypeSafe direct is /systemone; OpenRouter is /decisions. */
	path?: string;
	fetch?: typeof fetch;
	maxAttempts?: number;
	sleep?: (ms: number) => Promise<void>;
}): JevCaller {
	const doFetch = opts.fetch ?? fetch;
	const maxAttempts = opts.maxAttempts ?? 3;
	const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
	const path = (opts.path ?? '/systemone').replace(/^\/*/, '/');
	const url = opts.baseUrl.replace(/\/+$/, '') + path;

	return async (request) => {
		if (!opts.apiKey) throw new JevError('JEV_API_KEY is not set.');
		for (let attempt = 1; ; attempt++) {
			const res = await doFetch(url, {
				method: 'POST',
				headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
				body: JSON.stringify(request)
			});
			if (res.ok) {
				const data = (await res.json()) as JevResponse;
				if (!data?.answers) throw new JevError('JEV response has no answers.');
				return data;
			}
			if (RETRYABLE.has(res.status) && attempt < maxAttempts) {
				const retryAfter = Number(res.headers.get('retry-after'));
				await sleep(
					Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt
				);
				continue;
			}
			const text = await res.text().catch(() => '');
			throw new JevError(`JEV returned ${res.status}: ${text.slice(0, 300)}`, res.status);
		}
	};
}
