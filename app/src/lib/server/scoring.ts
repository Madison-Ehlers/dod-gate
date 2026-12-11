// Score a work item with a rubric version via JEV. See docs/architecture/02-scoring-flow.md.

import type { ChoiceCriteria, QuestionInput, ScoreCriteria } from '$lib/jev-types';
import { toJevQuestions } from '$lib/jev-types';
import { scoreAnswer, scoreRun, workItem } from './db/schema';
import type { JevAnswer, JevCaller, JevRequest } from './jev';
import { defaultWorkspace, versionForScoring, type Db } from './rubrics';

export type ItemKind = 'epic' | 'milestone' | 'issue' | 'subtask';

export type WorkItemInput = {
	source: string;
	externalId: string;
	url?: string;
	kind: ItemKind;
	title: string;
	body: string;
	labels: string[];
	parents: Omit<WorkItemInput, 'parents'>[]; // nearest first
};

type ScoringQuestion = QuestionInput & { id: string };

const PARENT_BODY_LIMIT = 1500;

export function buildState(item: WorkItemInput) {
	return {
		item: { kind: item.kind, title: item.title, body: item.body, labels: item.labels },
		parents: item.parents.map((p) => ({
			kind: p.kind,
			title: p.title,
			body: p.body.length > PARENT_BODY_LIMIT ? p.body.slice(0, PARENT_BODY_LIMIT) + '…' : p.body
		}))
	};
}

export function buildJevRequest(
	item: WorkItemInput,
	version: { jevModel: string; questions: QuestionInput[] }
): JevRequest {
	return {
		model: version.jevModel,
		state: buildState(item),
		questions: toJevQuestions(version.questions)
	};
}

/** Normalize one JEV answer to 0..1. Returns null when the answer doesn't fit the question. */
export function normalize(q: QuestionInput, a: JevAnswer | undefined): number | null {
	if (!a) return null;
	if (q.type === 'noul') return typeof a.noul === 'number' ? a.noul : null;
	if (q.type === 'score') {
		const levels = (q.criteria as ScoreCriteria).levels.length;
		return typeof a.score === 'number' ? Math.min(1, Math.max(0, a.score / (levels - 1))) : null;
	}
	const { passing } = q.criteria as ChoiceCriteria;
	if (a.probabilities && !Array.isArray(a.probabilities)) {
		const probs = a.probabilities;
		return passing.reduce((sum, option) => sum + (probs[option] ?? 0), 0);
	}
	return typeof a.choice === 'string' ? (passing.includes(a.choice) ? 1 : 0) : null;
}

export function interpret(
	questions: ScoringQuestion[],
	answers: Record<string, JevAnswer>,
	passScore: number
) {
	let totalWeight = 0;
	let weighted = 0;
	const results = questions.map((q) => {
		const raw = answers[q.key];
		const value = normalize(q, raw);
		const passed = value !== null && value >= q.threshold;
		totalWeight += q.weight;
		weighted += q.weight * (value ?? 0);
		return {
			questionId: q.id,
			key: q.key,
			required: q.required,
			raw: raw ?? null,
			value,
			confidence: typeof raw?.confidence === 'number' ? raw.confidence : null,
			passed
		};
	});
	const score = totalWeight ? Math.round((100 * weighted) / totalWeight) : 0;
	const passed = results.every((r) => r.passed || !r.required) && score >= passScore;
	return { score, passed, results };
}

/** Score one item: JEV call + store the run. A JEV failure is stored on the run, then rethrown. */
export async function scoreItem(
	db: Db,
	jev: JevCaller,
	input: { rubricId: string; version?: number; item: WorkItemInput }
) {
	const version = await versionForScoring(db, input.rubricId, input.version);
	const questions = version.questions as ScoringQuestion[];
	const request = buildJevRequest(input.item, { jevModel: version.jevModel, questions });
	const ws = await defaultWorkspace(db);

	// Store parents first (farthest first) so each item points at its nearest parent.
	let parentId: string | null = null;
	for (const p of [...input.item.parents].reverse()) {
		parentId = await upsertItem(db, ws.id, { ...p, parents: [] }, parentId);
	}
	const itemId = await upsertItem(db, ws.id, input.item, parentId);

	const started = Date.now();
	try {
		const response = await jev(request);
		const outcome = interpret(questions, response.answers, version.passScore);
		const runId = await db.transaction(async (tx) => {
			const [run] = await tx
				.insert(scoreRun)
				.values({
					workItemId: itemId,
					rubricVersionId: version.id,
					jevModel: response.model,
					state: request.state,
					score: outcome.score,
					passed: outcome.passed,
					durationMs: Date.now() - started
				})
				.returning({ id: scoreRun.id });
			await tx.insert(scoreAnswer).values(
				outcome.results.map((r) => ({
					scoreRunId: run.id,
					questionId: r.questionId,
					raw: r.raw,
					value: r.value,
					confidence: r.confidence,
					passed: r.passed
				}))
			);
			return run.id;
		});
		return { runId, rubricVersion: version.version, jevModel: response.model, ...outcome };
	} catch (e) {
		await db.insert(scoreRun).values({
			workItemId: itemId,
			rubricVersionId: version.id,
			state: request.state,
			durationMs: Date.now() - started,
			error: e instanceof Error ? e.message : String(e)
		});
		throw e;
	}
}

async function upsertItem(
	db: Db,
	workspaceId: string,
	item: WorkItemInput,
	parentId: string | null
) {
	const values = {
		workspaceId,
		source: item.source,
		externalId: item.externalId,
		url: item.url ?? null,
		kind: item.kind,
		title: item.title,
		body: item.body,
		labels: item.labels,
		parentId,
		fetchedAt: new Date()
	};
	const [row] = await db
		.insert(workItem)
		.values(values)
		.onConflictDoUpdate({
			target: [workItem.workspaceId, workItem.source, workItem.externalId],
			set: { ...values }
		})
		.returning({ id: workItem.id });
	return row.id;
}
