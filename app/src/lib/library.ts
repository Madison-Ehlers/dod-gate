// DODGate's library of well-worded "definition of done" questions.
// Customers add these to a rubric draft and edit the copy freely.

import type { QuestionInput } from './jev-types';

export type LibraryQuestion = Omit<QuestionInput, 'libraryId' | 'criteria'> & {
	criteria?: QuestionInput['criteria'];
	id: string;
	theme: 'Scope' | 'Acceptance criteria' | 'Verification' | 'Context' | 'Bugs';
	title: string;
};

export const LIBRARY: LibraryQuestion[] = [
	{
		id: 'scope.single_unit',
		theme: 'Scope',
		title: 'One reviewable unit of work',
		key: 'single_unit',
		type: 'score',
		instructions:
			'How well bounded is the work described in this item, judged against its parent items? Could it ship as one reviewable change?',
		criteria: {
			levels: [
				'Unbounded: an epic or a theme, not a task',
				'Several loosely related changes bundled together',
				'One change, but its edges are unclear',
				'One reviewable change with explicit boundaries'
			]
		},
		weight: 2,
		threshold: 0.67,
		required: true
	},
	{
		id: 'scope.out_of_scope',
		theme: 'Scope',
		title: 'Says what is out of scope',
		key: 'out_of_scope_stated',
		type: 'noul',
		instructions: 'Does the item say what nearby work it will NOT do?',
		criteria: {
			true: 'It names at least one related change that is explicitly excluded',
			false: 'Nothing marks the edges of the work'
		},
		weight: 1,
		threshold: 0.6,
		required: false
	},
	{
		id: 'scope.fits_parent',
		theme: 'Scope',
		title: 'Fits its parent',
		key: 'fits_parent',
		type: 'noul',
		instructions:
			'If the item has a parent (epic, milestone or parent issue), is it clearly a part of that parent and does it avoid repeating or contradicting it? If there is no parent, answer yes.',
		weight: 1,
		threshold: 0.7,
		required: false
	},
	{
		id: 'ac.present',
		theme: 'Acceptance criteria',
		title: 'Has acceptance criteria',
		key: 'has_acceptance_criteria',
		type: 'noul',
		instructions:
			'Does the item list explicit acceptance criteria or a definition of done, as separate items?',
		criteria: {
			true: 'There is a list of conditions that must hold for the work to be done',
			false: 'Done is implied or described only in prose'
		},
		weight: 2,
		threshold: 0.7,
		required: true
	},
	{
		id: 'ac.testable',
		theme: 'Acceptance criteria',
		title: 'Every criterion is testable',
		key: 'criteria_testable',
		type: 'noul',
		instructions:
			'Is every acceptance criterion specific and objectively testable, so that an engineer or an AI agent could write a pass/fail check for it without asking a follow-up question?',
		criteria: {
			true: 'Each criterion names a number, an exact behavior, or a concrete example',
			false:
				'At least one criterion relies on words like fast, intuitive, robust, clean or works well'
		},
		weight: 3,
		threshold: 0.75,
		required: true
	},
	{
		id: 'ac.observable',
		theme: 'Acceptance criteria',
		title: 'Criteria describe outcomes, not tasks',
		key: 'criteria_are_outcomes',
		type: 'noul',
		instructions:
			'Do the acceptance criteria describe observable outcomes (what a user, API or system does) rather than implementation steps (what the developer will do)?',
		weight: 1,
		threshold: 0.6,
		required: false
	},
	{
		id: 'verify.how',
		theme: 'Verification',
		title: 'Says how done is verified',
		key: 'verification_stated',
		type: 'noul',
		instructions:
			'Does the item say how completion will be verified: tests to add or run, commands, environments, test data, or a manual check with its expected result?',
		weight: 1,
		threshold: 0.6,
		required: false
	},
	{
		id: 'verify.no_open_questions',
		theme: 'Verification',
		title: 'No unresolved decisions',
		key: 'no_open_decisions',
		type: 'noul',
		instructions:
			'Is the item free of unresolved decisions, placeholders (TBD, TODO, ???) and open questions that would block someone from starting?',
		weight: 2,
		threshold: 0.7,
		required: true
	},
	{
		id: 'context.problem',
		theme: 'Context',
		title: 'Explains the problem',
		key: 'problem_explained',
		type: 'noul',
		instructions:
			'Does the item explain who is affected, what happens today, and why the change matters?',
		weight: 1,
		threshold: 0.6,
		required: false
	},
	{
		id: 'context.dependencies',
		theme: 'Context',
		title: 'Names dependencies',
		key: 'dependencies_named',
		type: 'choice',
		instructions:
			'Does the work depend on other work, access or decisions, and if so, are they named?',
		criteria: {
			options: {
				none: 'The work has no dependencies',
				named: 'Dependencies exist and each one is named or linked',
				unnamed: 'Dependencies clearly exist but are not named'
			},
			passing: ['none', 'named']
		},
		weight: 1,
		threshold: 0.6,
		required: false
	},
	{
		id: 'bugs.repro',
		theme: 'Bugs',
		title: 'Steps to reproduce',
		key: 'repro_steps',
		type: 'noul',
		instructions:
			'If this is a bug, does it give numbered steps to reproduce plus the expected and the actual behavior? If it is not a bug, answer yes.',
		weight: 2,
		threshold: 0.7,
		required: true
	}
];

export const THEMES = [...new Set(LIBRARY.map((q) => q.theme))];
