import { describe, expect, it } from 'vitest';
import { coerceQuestion, toJevQuestions, validateQuestions, type QuestionInput } from './jev-types';
import { LIBRARY } from './library';

const base = { weight: 1, threshold: 0.7, required: true };

describe('toJevQuestions', () => {
	it('builds the JEV payload for each type', () => {
		const out = toJevQuestions([
			{ ...base, key: 'a', type: 'noul', instructions: 'A?', criteria: { true: 'yes', false: '' } },
			{ ...base, key: 'b', type: 'noul', instructions: 'B?', criteria: null },
			{
				...base,
				key: 'c',
				type: 'score',
				instructions: 'C?',
				criteria: { levels: ['low', 'high'] }
			},
			{
				...base,
				key: 'd',
				type: 'choice',
				instructions: 'D?',
				criteria: { options: { x: null, y: 'why' }, passing: ['x'] }
			}
		]);
		expect(out).toEqual({
			a: { type: 'noul', instructions: 'A?', criteria: { true: 'yes' } },
			b: { type: 'noul', instructions: 'B?' },
			c: { type: 'score', instructions: 'C?', criteria: ['low', 'high'] },
			d: { type: 'choice', instructions: 'D?', criteria: { x: null, y: 'why' } }
		});
	});
});

describe('validateQuestions', () => {
	it('accepts every library question', () => {
		const qs = LIBRARY.map(({ id: _i, theme: _t, title: _ti, ...q }) => ({
			...q,
			criteria: q.criteria ?? null
		}));
		expect(validateQuestions(qs, 70)).toEqual([]);
	});

	it('reports each problem', () => {
		const qs: QuestionInput[] = [
			{ ...base, key: 'Bad Key', type: 'noul', instructions: ' ', criteria: null },
			{ ...base, key: 'dup', type: 'score', instructions: 'x', criteria: { levels: ['only one'] } },
			{
				...base,
				key: 'dup',
				type: 'choice',
				instructions: 'x',
				criteria: { options: { a: null }, passing: [] }
			}
		];
		const errors = validateQuestions(qs, 150).join('\n');
		for (const msg of [
			'Pass score',
			'key must be',
			'question is empty',
			'2 to 10 levels',
			'used twice',
			'passing'
		]) {
			expect(errors).toContain(msg);
		}
		expect(validateQuestions([], 70)).toContain('Add at least one question.');
	});
});

describe('coerceQuestion', () => {
	it('cleans untrusted input', () => {
		const q = coerceQuestion({
			key: ' k ',
			type: 'choice',
			instructions: 'Q',
			criteria: { options: { a: '', b: 'B' }, passing: ['a'] },
			weight: '2',
			required: false
		});
		expect(q).toMatchObject({
			key: 'k',
			weight: 2,
			required: false,
			criteria: { options: { a: null, b: 'B' }, passing: ['a'] }
		});
		expect(coerceQuestion({ type: 'weird' }).type).toBe('noul');
	});
});
