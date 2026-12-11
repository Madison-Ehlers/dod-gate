import { json } from '@sveltejs/kit';
import { JevError } from './jev';
import { RubricError } from './rubrics';

/** Turn known errors into JSON responses; rethrow anything else. */
export async function handle<T>(fn: () => Promise<T>, status = 200) {
	try {
		return json(await fn(), { status });
	} catch (e) {
		if (e instanceof RubricError)
			return json({ error: e.message, details: e.details }, { status: e.status });
		if (e instanceof JevError) return json({ error: e.message }, { status: 502 });
		throw e;
	}
}

export function versionParam(v: string) {
	const n = Number(v);
	if (!Number.isInteger(n) || n < 1)
		throw new RubricError('Version must be a positive whole number.', 400);
	return n;
}
