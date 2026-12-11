import { describe, expect, it } from 'vitest';
import { buildJevRequest, interpret, normalize, type WorkItemInput } from './scoring';
import type { QuestionInput } from '$lib/jev-types';

const q = (over: Partial<QuestionInput> & Pick<QuestionInput, 'key' | 'type'>) =>
	({
		id: over.key,
		instructions: 'q',
		criteria: null,
		weight: 1,
		threshold: 0.7,
		required: true,
		...over
	}) as QuestionInput & { id: string };

const noul = q({ key: 'testable', type: 'noul' });
const scale = q({
	key: 'scope',
	type: 'score',
	criteria: { levels: ['a', 'b', 'c', 'd'] },
	weight: 2
});
const choice = q({
	key: 'deps',
	type: 'choice',
	criteria: { options: { none: null, named: null, unnamed: null }, passing: ['none', 'named'] },
	required: false
});

describe('normalize', () => {
	it('maps each answer type to 0..1', () => {
		expect(normalize(noul, { noul: 0.8 })).toBe(0.8);
		expect(normalize(scale, { score: 1.5 })).toBe(0.5);
		expect(normalize(scale, { score: 9 })).toBe(1);
		expect(
			normalize(choice, {
				choice: 'unnamed',
				probabilities: { none: 0.1, named: 0.3, unnamed: 0.6 }
			})
		).toBeCloseTo(0.4);
		expect(normalize(choice, { choice: 'named' })).toBe(1);
		expect(normalize(noul, undefined)).toBeNull();
		expect(normalize(noul, { score: 1 })).toBeNull();
	});
});

describe('interpret', () => {
	it('weights the score and requires required questions to pass', () => {
		const out = interpret(
			[noul, scale, choice],
			{
				testable: { noul: 0.9 },
				scope: { score: 3, confidence: 0.8 },
				deps: { choice: 'unnamed' }
			},
			70
		);
		// (0.9*1 + 1*2 + 0*1) / 4 = 72.5 -> 73
		expect(out.score).toBe(73);
		expect(out.passed).toBe(true); // deps failed but is not required
		expect(out.results.find((r) => r.key === 'scope')?.confidence).toBe(0.8);
	});

	it('fails when a required question fails or is missing', () => {
		expect(
			interpret([noul, scale], { testable: { noul: 0.2 }, scope: { score: 3 } }, 0).passed
		).toBe(false);
		const missing = interpret([noul], {}, 0);
		expect(missing.passed).toBe(false);
		expect(missing.results[0].value).toBeNull();
	});

	it('fails under the pass score even when every question passes', () => {
		expect(
			interpret([q({ key: 'x', type: 'noul', threshold: 0.5 })], { x: { noul: 0.6 } }, 70).passed
		).toBe(false);
	});
});

describe('buildJevRequest', () => {
	it('sends the item with trimmed parents and the pinned model', () => {
		const item: WorkItemInput = {
			source: 'github',
			externalId: 'o/r#2',
			kind: 'subtask',
			title: 'Add button',
			body: 'b',
			labels: ['feature'],
			parents: [
				{
					source: 'github',
					externalId: 'o/r#1',
					kind: 'epic',
					title: 'CSV export',
					body: 'x'.repeat(2000),
					labels: []
				}
			]
		};
		const req = buildJevRequest(item, { jevModel: 'jev-1.14.0', questions: [noul] });
		expect(req.model).toBe('jev-1.14.0');
		const state = req.state as { item: { title: string }; parents: { body: string }[] };
		expect(state.item.title).toBe('Add button');
		expect(state.parents[0].body.length).toBe(1501);
		expect(Object.keys(req.questions)).toEqual(['testable']);
	});
});
