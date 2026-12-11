import { db } from '$lib/server/db';
import { handle, versionParam } from '$lib/server/http';
import { getVersion, saveDraft } from '$lib/server/rubrics';
import { toJevQuestions } from '$lib/jev-types';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) =>
	handle(async () => {
		const v = await getVersion(db, params.id, versionParam(params.version));
		return { ...v, jevQuestions: toJevQuestions(v.questions) };
	});

/** Replace a draft's settings and questions. */
export const PUT: RequestHandler = async ({ params, request }) => {
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	return handle(() => saveDraft(db, params.id, versionParam(params.version), body));
};
