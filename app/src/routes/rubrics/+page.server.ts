import { fail, redirect } from '@sveltejs/kit';
import { JEV_MODEL } from '$app/env/private';
import { db } from '$lib/server/db';
import { str } from '$lib/jev-types';
import { createRubric, listRubrics, RubricError } from '$lib/server/rubrics';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ rubrics: await listRubrics(db) });

export const actions: Actions = {
	create: async ({ request }) => {
		const form = await request.formData();
		let id: string;
		try {
			id = (
				await createRubric(db, {
					name: str(form.get('name')),
					jevModel: JEV_MODEL ?? 'jev-1.14.0'
				})
			).id;
		} catch (e) {
			if (e instanceof RubricError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/rubrics/${id}/v/1`);
	}
};
