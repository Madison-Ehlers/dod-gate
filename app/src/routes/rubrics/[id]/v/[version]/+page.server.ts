import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import {
	getRubric,
	getVersion,
	newDraft,
	publishDraft,
	RubricError,
	saveDraft
} from '$lib/server/rubrics';
import { LIBRARY } from '$lib/library';
import { str, toJevQuestions, type QuestionInput } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	try {
		const rubric = await getRubric(db, params.id);
		const version = await getVersion(db, params.id, Number(params.version));
		const questions = version.questions as unknown as (QuestionInput & { id: string })[];
		return {
			rubric,
			version,
			questions,
			jevQuestions: toJevQuestions(questions),
			library: LIBRARY
		};
	} catch (e) {
		if (e instanceof RubricError) error(e.status, e.message);
		throw e;
	}
};

async function save(params: { id: string; version: string }, form: FormData) {
	const draft = JSON.parse(str(form.get('draft'), '{}')) as Record<string, unknown>;
	await saveDraft(db, params.id, Number(params.version), draft);
}

function failWith(e: unknown) {
	if (e instanceof RubricError) return fail(e.status, { error: e.message, details: e.details });
	throw e;
}

export const actions: Actions = {
	save: async ({ params, request }) => {
		try {
			await save(params, await request.formData());
			return { saved: true };
		} catch (e) {
			return failWith(e);
		}
	},
	publish: async ({ params, request }) => {
		try {
			await save(params, await request.formData());
			await publishDraft(db, params.id, Number(params.version));
			return { published: true };
		} catch (e) {
			return failWith(e);
		}
	},
	newVersion: async ({ params }) => {
		let version: number;
		try {
			version = (await newDraft(db, params.id)).version;
		} catch (e) {
			return failWith(e);
		}
		redirect(303, `/rubrics/${params.id}/v/${version}`);
	}
};
