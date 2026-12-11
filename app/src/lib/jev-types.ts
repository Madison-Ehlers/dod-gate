// Shapes shared by the UI and the server: DODGate questions and the JEV payload built from them.

export type QuestionType = 'noul' | 'score' | 'choice';

export type NoulCriteria = { true?: string; false?: string };
export type ScoreCriteria = { levels: string[] };
export type ChoiceCriteria = { options: Record<string, string | null>; passing: string[] };
export type QuestionCriteria = NoulCriteria | ScoreCriteria | ChoiceCriteria | null;

export type QuestionInput = {
	key: string;
	type: QuestionType;
	instructions: string;
	criteria: QuestionCriteria;
	weight: number;
	threshold: number;
	required: boolean;
	libraryId?: string | null;
};

export type JevQuestion =
	| { type: 'noul'; instructions: string; criteria?: { true?: string; false?: string } }
	| { type: 'score'; instructions: string; criteria: string[] }
	| { type: 'choice'; instructions: string; criteria: Record<string, string | null> };

/** A string from untrusted input: strings and numbers pass through, anything else becomes the fallback. */
export function str(v: unknown, fallback = ''): string {
	return typeof v === 'string'
		? v
		: typeof v === 'number' || typeof v === 'boolean'
			? String(v)
			: fallback;
}

export const KEY_RE = /^[a-z][a-z0-9_]{0,63}$/;

/** The `questions` object sent to JEV, keyed by question key. */
export function toJevQuestions(questions: QuestionInput[]): Record<string, JevQuestion> {
	const out: Record<string, JevQuestion> = {};
	for (const q of questions) {
		if (q.type === 'noul') {
			const c = (q.criteria ?? {}) as NoulCriteria;
			const criteria: { true?: string; false?: string } = {};
			if (c.true?.trim()) criteria.true = c.true.trim();
			if (c.false?.trim()) criteria.false = c.false.trim();
			out[q.key] = Object.keys(criteria).length
				? { type: 'noul', instructions: q.instructions, criteria }
				: { type: 'noul', instructions: q.instructions };
		} else if (q.type === 'score') {
			out[q.key] = {
				type: 'score',
				instructions: q.instructions,
				criteria: (q.criteria as ScoreCriteria).levels
			};
		} else {
			out[q.key] = {
				type: 'choice',
				instructions: q.instructions,
				criteria: (q.criteria as ChoiceCriteria).options
			};
		}
	}
	return out;
}

/** Problems that block publishing. Empty list = publishable. */
export function validateQuestions(questions: QuestionInput[], passScore: number): string[] {
	const errors: string[] = [];
	if (!questions.length) errors.push('Add at least one question.');
	if (!(passScore >= 0 && passScore <= 100)) errors.push('Pass score must be between 0 and 100.');
	const seen = new Set<string>();
	for (const q of questions) {
		const name = q.key || '(no key)';
		if (!KEY_RE.test(q.key))
			errors.push(`${name}: key must be lowercase letters, digits or _, starting with a letter.`);
		if (seen.has(q.key)) errors.push(`${name}: key is used twice.`);
		seen.add(q.key);
		if (!q.instructions.trim()) errors.push(`${name}: the question is empty.`);
		if (!(q.weight > 0)) errors.push(`${name}: weight must be above 0.`);
		if (!(q.threshold >= 0 && q.threshold <= 1))
			errors.push(`${name}: threshold must be between 0 and 1.`);
		if (q.type === 'score') {
			const levels = (q.criteria as ScoreCriteria | null)?.levels ?? [];
			if (levels.length < 2 || levels.length > 10)
				errors.push(`${name}: a score question needs 2 to 10 levels.`);
			if (levels.some((l) => !l.trim())) errors.push(`${name}: a level is empty.`);
		}
		if (q.type === 'choice') {
			const c = q.criteria as ChoiceCriteria | null;
			const options = Object.keys(c?.options ?? {});
			if (options.length < 1 || options.length > 255)
				errors.push(`${name}: a choice question needs 1 to 255 options.`);
			if (!c?.passing?.length) errors.push(`${name}: mark at least one option as passing.`);
			else if (c.passing.some((p) => !options.includes(p)))
				errors.push(`${name}: a passing option isn't in the options.`);
		}
	}
	return errors;
}

/** Coerce untrusted JSON (a form or API body) into a QuestionInput. Shape problems surface in validateQuestions. */
export function coerceQuestion(raw: Record<string, unknown>): QuestionInput {
	const type: QuestionType = raw.type === 'score' || raw.type === 'choice' ? raw.type : 'noul';
	const c = (raw.criteria ?? null) as Record<string, unknown> | null;
	let criteria: QuestionCriteria = null;
	if (type === 'noul' && c) criteria = { true: str(c.true), false: str(c.false) };
	if (type === 'score')
		criteria = { levels: Array.isArray(c?.levels) ? c.levels.map((l) => str(l)) : [] };
	if (type === 'choice') {
		const options: Record<string, string | null> = {};
		for (const [k, v] of Object.entries((c?.options as Record<string, unknown>) ?? {})) {
			options[k] = str(v) || null;
		}
		criteria = { options, passing: Array.isArray(c?.passing) ? c.passing.map((p) => str(p)) : [] };
	}
	return {
		key: str(raw.key).trim(),
		type,
		instructions: str(raw.instructions).trim(),
		criteria,
		weight: Number(raw.weight ?? 1),
		threshold: Number(raw.threshold ?? 0.7),
		required: Boolean(raw.required ?? true),
		libraryId: str(raw.libraryId) || null
	};
}
