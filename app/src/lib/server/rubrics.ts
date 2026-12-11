// Rubrics (definitions of done) and their versions. See docs/architecture/04-question-versioning.md.

import { createHash } from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './db/schema';
import { question, rubric, rubricVersion, workspace } from './db/schema';
import {
	coerceQuestion,
	str,
	toJevQuestions,
	validateQuestions,
	type QuestionInput
} from '$lib/jev-types';

export type Db = PostgresJsDatabase<typeof schema>;

export class RubricError extends Error {
	constructor(
		message: string,
		readonly status = 400,
		readonly details: string[] = []
	) {
		super(message);
	}
}

export type DraftInput = {
	passScore: number;
	changelog: string;
	jevModel: string;
	questions: QuestionInput[];
};

export async function defaultWorkspace(db: Db) {
	const [ws] = await db
		.insert(workspace)
		.values({ name: 'Default', slug: 'default' })
		.onConflictDoUpdate({ target: workspace.slug, set: { slug: 'default' } })
		.returning();
	return ws;
}

export async function listRubrics(db: Db) {
	const rubrics = await db.select().from(rubric).orderBy(desc(rubric.createdAt));
	const versions = await db.select().from(rubricVersion).orderBy(desc(rubricVersion.version));
	return rubrics.map((r) => {
		const own = versions.filter((v) => v.rubricId === r.id);
		return {
			...r,
			published: own.find((v) => v.status === 'published') ?? null,
			draft: own.find((v) => v.status === 'draft') ?? null,
			versionCount: own.length
		};
	});
}

export async function createRubric(
	db: Db,
	input: { name: string; description?: string; jevModel: string }
) {
	const name = input.name.trim();
	if (!name) throw new RubricError('Give the definition of done a name.');
	const ws = await defaultWorkspace(db);
	return db.transaction(async (tx) => {
		const [r] = await tx
			.insert(rubric)
			.values({ workspaceId: ws.id, name, description: input.description?.trim() ?? '' })
			.returning();
		await tx.insert(rubricVersion).values({ rubricId: r.id, version: 1, jevModel: input.jevModel });
		return r;
	});
}

export async function getRubric(db: Db, id: string) {
	const [r] = await db.select().from(rubric).where(eq(rubric.id, id));
	if (!r) throw new RubricError('Definition of done not found.', 404);
	const versions = await db
		.select()
		.from(rubricVersion)
		.where(eq(rubricVersion.rubricId, id))
		.orderBy(desc(rubricVersion.version));
	return { ...r, versions };
}

export async function getVersion(db: Db, rubricId: string, version: number) {
	const [v] = await db
		.select()
		.from(rubricVersion)
		.where(and(eq(rubricVersion.rubricId, rubricId), eq(rubricVersion.version, version)));
	if (!v) throw new RubricError(`Version ${version} not found.`, 404);
	const questions = await db
		.select()
		.from(question)
		.where(eq(question.rubricVersionId, v.id))
		.orderBy(asc(question.position));
	return { ...v, questions };
}

/** Latest published version, or a pinned version number. */
export async function versionForScoring(db: Db, rubricId: string, version?: number) {
	if (version) {
		const v = await getVersion(db, rubricId, version);
		if (v.status === 'draft')
			throw new RubricError('Drafts can’t be used for scoring; publish it first.');
		return v;
	}
	const [v] = await db
		.select()
		.from(rubricVersion)
		.where(and(eq(rubricVersion.rubricId, rubricId), eq(rubricVersion.status, 'published')));
	if (!v) throw new RubricError('This definition of done has no published version yet.', 409);
	return getVersion(db, rubricId, v.version);
}

/** Start a draft copied from the latest published version. Returns the existing draft if there is one. */
export async function newDraft(db: Db, rubricId: string) {
	const r = await getRubric(db, rubricId);
	const existing = r.versions.find((v) => v.status === 'draft');
	if (existing) return existing;
	const source = r.versions.find((v) => v.status === 'published') ?? r.versions[0];
	const nextVersion = (r.versions[0]?.version ?? 0) + 1;
	return db.transaction(async (tx) => {
		const [draft] = await tx
			.insert(rubricVersion)
			.values({
				rubricId,
				version: nextVersion,
				jevModel: source.jevModel,
				passScore: source.passScore
			})
			.returning();
		const qs = await tx.select().from(question).where(eq(question.rubricVersionId, source.id));
		if (qs.length) {
			await tx
				.insert(question)
				.values(qs.map(({ id: _id, ...q }) => ({ ...q, rubricVersionId: draft.id })));
		}
		return draft;
	});
}

export function coerceDraft(raw: Record<string, unknown>, fallbackModel: string): DraftInput {
	return {
		passScore: Number(raw.passScore ?? 70),
		changelog: str(raw.changelog),
		jevModel: str(raw.jevModel) || fallbackModel,
		questions: (Array.isArray(raw.questions)
			? (raw.questions as Record<string, unknown>[])
			: []
		).map((q) => coerceQuestion(q ?? {}))
	};
}

export async function saveDraft(
	db: Db,
	rubricId: string,
	version: number,
	raw: Record<string, unknown>
) {
	const v = await getVersion(db, rubricId, version);
	const input = coerceDraft(raw, v.jevModel);
	const keys = input.questions.map((q) => q.key);
	if (keys.some((k) => !k)) throw new RubricError('Every question needs a key.', 422);
	if (new Set(keys).size !== keys.length) throw new RubricError('Two questions share a key.', 422);
	if (v.status !== 'draft')
		throw new RubricError('Published versions can’t be changed. Start a new version.', 409);
	await db.transaction(async (tx) => {
		await tx
			.update(rubricVersion)
			.set({ passScore: input.passScore, changelog: input.changelog, jevModel: input.jevModel })
			.where(eq(rubricVersion.id, v.id));
		await tx.delete(question).where(eq(question.rubricVersionId, v.id));
		if (input.questions.length) {
			await tx.insert(question).values(
				input.questions.map((q, i) => ({
					rubricVersionId: v.id,
					key: q.key,
					position: i,
					type: q.type,
					instructions: q.instructions,
					criteria: q.criteria,
					weight: q.weight,
					threshold: q.threshold,
					required: q.required,
					libraryId: q.libraryId ?? null
				}))
			);
		}
	});
	return getVersion(db, rubricId, version);
}

export function contentHash(v: {
	jevModel: string;
	passScore: number;
	questions: QuestionInput[];
}) {
	const payload = {
		jevModel: v.jevModel,
		passScore: v.passScore,
		jev: toJevQuestions(v.questions),
		scoring: v.questions.map((q) => [q.key, q.weight, q.threshold, q.required, q.criteria])
	};
	return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export async function publishDraft(db: Db, rubricId: string, version: number) {
	const v = await getVersion(db, rubricId, version);
	if (v.status !== 'draft') throw new RubricError('Only a draft can be published.', 409);
	const qs = v.questions as QuestionInput[];
	const problems = validateQuestions(qs, v.passScore);
	if (problems.length) throw new RubricError('Fix these before publishing.', 422, problems);
	const hash = contentHash({ jevModel: v.jevModel, passScore: v.passScore, questions: qs });

	const [current] = await db
		.select()
		.from(rubricVersion)
		.where(and(eq(rubricVersion.rubricId, rubricId), eq(rubricVersion.status, 'published')));
	if (current?.contentHash === hash) {
		throw new RubricError(`Nothing changed since version ${current.version}.`, 409);
	}

	await db.transaction(async (tx) => {
		if (current) {
			await tx
				.update(rubricVersion)
				.set({ status: 'archived' })
				.where(eq(rubricVersion.id, current.id));
		}
		await tx
			.update(rubricVersion)
			.set({ status: 'published', contentHash: hash, publishedAt: new Date() })
			.where(eq(rubricVersion.id, v.id));
	});
	return getVersion(db, rubricId, version);
}
