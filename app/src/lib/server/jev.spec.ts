import { describe, expect, it, vi } from 'vitest';
import { createJevClient, JevError } from './jev';

const request = {
	model: 'jev-1.14.0',
	state: 'x',
	questions: { a: { type: 'noul' as const, instructions: 'A?' } }
};
const ok = () =>
	new Response(JSON.stringify({ model: 'jev-1.14.0', answers: { a: { noul: 0.9 } } }), {
		status: 200
	});

describe('createJevClient', () => {
	it('posts to /systemone with the key', async () => {
		const fetch = vi.fn(async () => ok());
		const jev = createJevClient({ apiKey: 'k', baseUrl: 'https://jev.test/v1/', fetch });
		expect((await jev(request)).answers.a.noul).toBe(0.9);
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://jev.test/v1/systemone');
		expect((init.headers as Record<string, string>).Authorization).toBe('Bearer k');
		expect(JSON.parse(init.body as string)).toEqual(request);
	});

	it('posts to a configured path', async () => {
		const fetch = vi.fn(async () => ok());
		const jev = createJevClient({
			apiKey: 'k',
			baseUrl: 'https://jev.test/api/alpha',
			path: 'decisions',
			fetch
		});
		await jev(request);
		expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe(
			'https://jev.test/api/alpha/decisions'
		);
	});

	it('retries 429 and honors Retry-After', async () => {
		const sleep = vi.fn(async () => {});
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '2' } }))
			.mockResolvedValueOnce(ok());
		const jev = createJevClient({ apiKey: 'k', baseUrl: 'https://jev.test', fetch, sleep });
		await jev(request);
		expect(sleep).toHaveBeenCalledWith(2000);
	});

	it('fails clearly without a key or on an error status', async () => {
		await expect(createJevClient({ baseUrl: 'x' })(request)).rejects.toThrow('JEV_API_KEY');
		const fetch = vi.fn(async () => new Response('bad question', { status: 400 }));
		await expect(
			createJevClient({ apiKey: 'k', baseUrl: 'x', fetch })(request)
		).rejects.toBeInstanceOf(JevError);
	});
});
