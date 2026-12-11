import { db } from '$lib/server/db';
import { handle, versionParam } from '$lib/server/http';
import { publishDraft } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ params }) =>
	handle(() => publishDraft(db, params.id, versionParam(params.version)));
