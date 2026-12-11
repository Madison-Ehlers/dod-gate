import { db } from '$lib/server/db';
import { handle } from '$lib/server/http';
import { getRubric, newDraft } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) =>
	handle(async () => (await getRubric(db, params.id)).versions);

export const POST: RequestHandler = ({ params }) => handle(() => newDraft(db, params.id), 201);
