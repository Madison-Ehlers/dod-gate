import {
	boolean,
	doublePrecision,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	real,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import type { QuestionCriteria } from '$lib/jev-types';

export const versionStatus = pgEnum('version_status', ['draft', 'published', 'archived']);
export const questionType = pgEnum('question_type', ['noul', 'score', 'choice']);
export const itemKind = pgEnum('item_kind', ['epic', 'milestone', 'issue', 'subtask']);

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const workspace = pgTable('workspace', {
	id: id(),
	name: text('name').notNull(),
	slug: text('slug').notNull().unique(),
	createdAt: createdAt()
});

export const rubric = pgTable('rubric', {
	id: id(),
	workspaceId: uuid('workspace_id')
		.notNull()
		.references(() => workspace.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	description: text('description').notNull().default(''),
	createdAt: createdAt()
});

export const rubricVersion = pgTable(
	'rubric_version',
	{
		id: id(),
		rubricId: uuid('rubric_id')
			.notNull()
			.references(() => rubric.id, { onDelete: 'cascade' }),
		version: integer('version').notNull(),
		status: versionStatus('status').notNull().default('draft'),
		jevModel: text('jev_model').notNull(),
		passScore: integer('pass_score').notNull().default(70),
		changelog: text('changelog').notNull().default(''),
		contentHash: text('content_hash'),
		createdAt: createdAt(),
		publishedAt: timestamp('published_at', { withTimezone: true })
	},
	(t) => [uniqueIndex('rubric_version_unique').on(t.rubricId, t.version)]
);

export const question = pgTable(
	'question',
	{
		id: id(),
		rubricVersionId: uuid('rubric_version_id')
			.notNull()
			.references(() => rubricVersion.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		position: integer('position').notNull(),
		type: questionType('type').notNull(),
		instructions: text('instructions').notNull(),
		criteria: jsonb('criteria').$type<QuestionCriteria>(),
		weight: real('weight').notNull().default(1),
		threshold: real('threshold').notNull().default(0.7),
		required: boolean('required').notNull().default(true),
		libraryId: text('library_id')
	},
	(t) => [uniqueIndex('question_key_unique').on(t.rubricVersionId, t.key)]
);

export const workItem = pgTable(
	'work_item',
	{
		id: id(),
		workspaceId: uuid('workspace_id')
			.notNull()
			.references(() => workspace.id, { onDelete: 'cascade' }),
		source: text('source').notNull(),
		externalId: text('external_id').notNull(),
		url: text('url'),
		kind: itemKind('kind').notNull().default('issue'),
		title: text('title').notNull(),
		body: text('body').notNull().default(''),
		labels: jsonb('labels').$type<string[]>().notNull().default([]),
		parentId: uuid('parent_id').references((): AnyPgColumn => workItem.id, {
			onDelete: 'set null'
		}),
		fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('work_item_unique').on(t.workspaceId, t.source, t.externalId)]
);

export const scoreRun = pgTable('score_run', {
	id: id(),
	workItemId: uuid('work_item_id')
		.notNull()
		.references(() => workItem.id, { onDelete: 'cascade' }),
	rubricVersionId: uuid('rubric_version_id')
		.notNull()
		.references(() => rubricVersion.id),
	jevModel: text('jev_model'),
	state: jsonb('state').notNull(),
	score: integer('score'),
	passed: boolean('passed'),
	durationMs: integer('duration_ms'),
	error: text('error'),
	createdAt: createdAt()
});

export const scoreAnswer = pgTable('score_answer', {
	id: id(),
	scoreRunId: uuid('score_run_id')
		.notNull()
		.references(() => scoreRun.id, { onDelete: 'cascade' }),
	questionId: uuid('question_id')
		.notNull()
		.references(() => question.id),
	raw: jsonb('raw'),
	value: doublePrecision('value'),
	confidence: doublePrecision('confidence'),
	passed: boolean('passed').notNull()
});
