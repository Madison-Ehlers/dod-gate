// Integration tests against a real Postgres. Set TEST_DATABASE_URL (schema pushed) to run them.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from './db/schema';
import type { JevCaller } from './jev';
import {
	createRubric,
	getRubric,
	getVersion,
	newDraft,
	publishDraft,
	RubricError,
	saveDraft,
	versionForScoring
} from './rubrics';
import { scoreItem } from './scoring';

const url = process.env.TEST_DATABASE_URL;
const client = url ? postgres(url, { onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : (null as never);

const question = (key: string, instructions = 'Is it testable?') => ({
	key,
	type: 'noul',
	instructions,
	criteria: null,
	weight: 1,
	threshold: 0.7,
	required: true
});

describe.skipIf(!url)('rubric versioning (Postgres)', () => {
	beforeEach(async () => {
		await client!`truncate workspace, rubric, rubric_version, question, work_item, score_run, score_answer cascade`;
	});
	afterAll(async () => {
		await client?.end();
	});

	it('drafts, publishes, and versions immutably', async () => {
		const r = await createRubric(db, { name: 'Agent ready', jevModel: 'jev-1.14.0' });
		await expect(publishDraft(db, r.id, 1)).rejects.toThrow('Fix these');

		await saveDraft(db, r.id, 1, { passScore: 60, questions: [question('testable')] });
		const v1 = await publishDraft(db, r.id, 1);
		expect(v1.status).toBe('published');
		expect(v1.contentHash).toMatch(/^[0-9a-f]{64}$/);
		await expect(saveDraft(db, r.id, 1, { questions: [] })).rejects.toThrow('can’t be changed');

		const draft = await newDraft(db, r.id);
		expect(draft.version).toBe(2);
		expect((await newDraft(db, r.id)).id).toBe(draft.id); // only one draft at a time
		expect((await getVersion(db, r.id, 2)).questions.map((q) => q.key)).toEqual(['testable']);

		await expect(publishDraft(db, r.id, 2)).rejects.toThrow('Nothing changed');
		await saveDraft(db, r.id, 2, {
			passScore: 60,
			questions: [question('testable', 'Is every criterion testable?')]
		});
		await publishDraft(db, r.id, 2);

		const versions = (await getRubric(db, r.id)).versions;
		expect(versions.map((v) => [v.version, v.status])).toEqual([
			[2, 'published'],
			[1, 'archived']
		]);
		expect((await versionForScoring(db, r.id)).version).toBe(2);
		expect((await versionForScoring(db, r.id, 1)).questions[0].instructions).toBe(
			'Is it testable?'
		);
	});

	it('rejects duplicate keys on save', async () => {
		const r = await createRubric(db, { name: 'x', jevModel: 'jev-1.14.0' });
		await expect(
			saveDraft(db, r.id, 1, { questions: [question('a'), question('a')] })
		).rejects.toBeInstanceOf(RubricError);
	});

	it('scores an item and stores every answer linked to its question', async () => {
		const r = await createRubric(db, { name: 'x', jevModel: 'jev-1.14.0' });
		await saveDraft(db, r.id, 1, {
			passScore: 50,
			questions: [question('testable'), question('scoped', 'Is it scoped?')]
		});
		await publishDraft(db, r.id, 1);

		const jev: JevCaller = async (req) => {
			expect(Object.keys(req.questions)).toEqual(['testable', 'scoped']);
			return { model: 'jev-1.14.0', answers: { testable: { noul: 0.9 }, scoped: { noul: 0.4 } } };
		};
		const result = await scoreItem(db, jev, {
			rubricId: r.id,
			item: {
				source: 'github',
				externalId: 'o/r#2',
				kind: 'subtask',
				title: 'Add button',
				body: '',
				labels: [],
				parents: [
					{
						source: 'github',
						externalId: 'o/r#1',
						kind: 'epic',
						title: 'Export',
						body: '',
						labels: []
					}
				]
			}
		});
		expect(result).toMatchObject({ score: 65, passed: false, rubricVersion: 1 });

		const items = await db.select().from(schema.workItem);
		const child = items.find((i) => i.externalId === 'o/r#2')!;
		expect(child.parentId).toBe(items.find((i) => i.externalId === 'o/r#1')!.id);
		const answers = await db.select().from(schema.scoreAnswer);
		expect(answers).toHaveLength(2);
		expect(answers.every((a) => a.questionId)).toBe(true);
	});

	it('stores a failed JEV call on the run', async () => {
		const r = await createRubric(db, { name: 'x', jevModel: 'jev-1.14.0' });
		await saveDraft(db, r.id, 1, { questions: [question('a')] });
		await publishDraft(db, r.id, 1);
		const jev: JevCaller = async () => {
			throw new Error('JEV down');
		};
		await expect(
			scoreItem(db, jev, {
				rubricId: r.id,
				item: {
					source: 'manual',
					externalId: '1',
					kind: 'issue',
					title: 't',
					body: '',
					labels: [],
					parents: []
				}
			})
		).rejects.toThrow('JEV down');
		const [run] = await db.select().from(schema.scoreRun);
		expect(run.error).toBe('JEV down');
	});
});
