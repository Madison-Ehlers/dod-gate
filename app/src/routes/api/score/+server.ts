import { db } from '$lib/server/db';
import { handle } from '$lib/server/http';
import { jev } from '$lib/server/jev-client';
import { RubricError } from '$lib/server/rubrics';
import { scoreItem, type ItemKind, type WorkItemInput } from '$lib/server/scoring';
import { str } from '$lib/jev-types';
import type { RequestHandler } from './$types';

type Raw = Record<string, unknown>;
const KINDS: ItemKind[] = ['epic', 'milestone', 'issue', 'subtask'];

function toItem(raw: Raw, fallbackSource: string): Omit<WorkItemInput, 'parents'> {
	const kind = str(raw.kind) as ItemKind;
	return {
		source: str(raw.source) || fallbackSource,
		externalId: str(raw.externalId),
		url: str(raw.url) || undefined,
		kind: KINDS.includes(kind) ? kind : 'issue',
		title: str(raw.title),
		body: str(raw.body),
		labels: Array.isArray(raw.labels) ? raw.labels.map((l) => str(l)) : []
	};
}

/**
 * Score work items with a rubric's published version.
 * Body: { rubricId, version?, items: WorkItem[] }, each item with `parents` nearest first.
 * Tracker fetching (GitHub) comes with the MCP server; for now the caller sends each item with its parents.
 */
export const POST: RequestHandler = async ({ request }) => {
	const body = (await request.json().catch(() => ({}))) as Raw;
	return handle(async () => {
		const rubricId = str(body.rubricId);
		if (!rubricId) throw new RubricError('rubricId is required.');
		const version = typeof body.version === 'number' ? body.version : undefined;
		const rawItems = Array.isArray(body.items) ? (body.items as Raw[]) : [];
		if (!rawItems.length) throw new RubricError('Send at least one item.');

		const results = [];
		for (const raw of rawItems) {
			const base = toItem(raw, 'manual');
			const parents = Array.isArray(raw.parents)
				? (raw.parents as Raw[]).map((p) => toItem(p, base.source))
				: [];
			if (!base.externalId || !base.title)
				throw new RubricError('Each item needs externalId and title.');
			const outcome = await scoreItem(db, jev, { rubricId, version, item: { ...base, parents } });
			results.push({ externalId: base.externalId, ...outcome });
		}
		return { results };
	});
};
