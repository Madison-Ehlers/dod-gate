<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import type {
		ChoiceCriteria,
		NoulCriteria,
		QuestionInput,
		QuestionType,
		ScoreCriteria
	} from '$lib/jev-types';
	import type { LibraryQuestion } from '$lib/library';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Editor state for a draft. Choice options are edited as rows, then folded back into criteria on save.
	type EditQuestion = QuestionInput & {
		levels: string[];
		options: { key: string; description: string; passing: boolean }[];
		noulTrue: string;
		noulFalse: string;
	};

	function toEdit(q: QuestionInput): EditQuestion {
		const c = q.criteria;
		return {
			...q,
			levels: q.type === 'score' ? [...(c as ScoreCriteria).levels] : ['', ''],
			options:
				q.type === 'choice'
					? Object.entries((c as ChoiceCriteria).options).map(([key, d]) => ({
							key,
							description: d ?? '',
							passing: (c as ChoiceCriteria).passing.includes(key)
						}))
					: [{ key: 'yes', description: '', passing: true }],
			noulTrue: q.type === 'noul' ? ((c as NoulCriteria | null)?.true ?? '') : '',
			noulFalse: q.type === 'noul' ? ((c as NoulCriteria | null)?.false ?? '') : ''
		};
	}

	function fromEdit(q: EditQuestion): QuestionInput {
		const criteria =
			q.type === 'score'
				? { levels: q.levels }
				: q.type === 'choice'
					? {
							options: Object.fromEntries(q.options.map((o) => [o.key, o.description || null])),
							passing: q.options.filter((o) => o.passing).map((o) => o.key)
						}
					: { true: q.noulTrue, false: q.noulFalse };
		return {
			key: q.key,
			type: q.type,
			instructions: q.instructions,
			criteria,
			weight: Number(q.weight),
			threshold: Number(q.threshold),
			required: q.required,
			libraryId: q.libraryId ?? null
		};
	}

	const isDraft = $derived(data.version.status === 'draft');
	let questions = $state<EditQuestion[]>([]);
	let passScore = $state(70);
	let changelog = $state('');
	let jevModel = $state('');
	$effect.pre(() => {
		questions = data.questions.map(toEdit);
		passScore = data.version.passScore;
		changelog = data.version.changelog;
		jevModel = data.version.jevModel;
	});

	const draftJson = $derived(
		JSON.stringify({ passScore, changelog, jevModel, questions: questions.map(fromEdit) })
	);
	const usedLibrary = $derived(new Set(questions.map((q) => q.libraryId).filter(Boolean)));
	const themes = $derived([...new Set(data.library.map((l) => l.theme))]);

	function addFromLibrary(l: LibraryQuestion) {
		const { id, theme: _t, title: _ti, ...q } = l;
		let key = q.key;
		for (let i = 2; questions.some((x) => x.key === key); i++) key = `${q.key}_${i}`;
		questions.push(toEdit({ ...q, criteria: q.criteria ?? null, key, libraryId: id }));
	}

	function addBlank() {
		questions.push(
			toEdit({
				key: `question_${questions.length + 1}`,
				type: 'noul',
				instructions: '',
				criteria: null,
				weight: 1,
				threshold: 0.7,
				required: true
			})
		);
	}

	function move(i: number, d: number) {
		const j = i + d;
		if (j < 0 || j >= questions.length) return;
		[questions[i], questions[j]] = [questions[j], questions[i]];
	}

	const statusVariant = { draft: 'outline', published: 'default', archived: 'secondary' } as const;
	const typeLabel: Record<QuestionType, string> = {
		noul: 'Yes / no',
		score: 'Scale',
		choice: 'Choice'
	};
</script>

<div class="grid gap-10 py-12 lg:grid-cols-[1fr_14rem]">
	<div class="min-w-0">
		<div class="flex flex-wrap items-center gap-3">
			<h1 class="text-2xl font-semibold tracking-tight">{data.rubric.name}</h1>
			<Badge variant={statusVariant[data.version.status]}>
				v{data.version.version}
				{data.version.status}
			</Badge>
		</div>

		{#if form?.error}
			<div class="mt-6 rounded-md border border-destructive/40 p-4 text-sm">
				<p class="font-medium text-destructive">{form.error}</p>
				{#if form.details?.length}
					<ul class="mt-2 list-disc pl-5 text-muted-foreground">
						{#each form.details as d (d)}<li>{d}</li>{/each}
					</ul>
				{/if}
			</div>
		{:else if form?.published}
			<p class="mt-6 text-sm text-muted-foreground">
				Published. Scoring now uses v{data.version.version}.
			</p>
		{:else if form?.saved}
			<p class="mt-6 text-sm text-muted-foreground">Saved.</p>
		{/if}

		{#if isDraft}
			<form
				method="POST"
				use:enhance={() =>
					({ update }) =>
						update({ reset: false })}
				class="mt-8 space-y-6"
			>
				<input type="hidden" name="draft" value={draftJson} />

				{#each questions as q, i (i)}
					<Card.Root class="gap-4 py-5">
						<Card.Content class="space-y-4">
							<div class="flex flex-wrap items-end gap-3">
								<div class="grid gap-1.5">
									<Label for={`key-${i}`}>Key</Label>
									<Input id={`key-${i}`} bind:value={q.key} class="w-48 font-mono text-xs" />
								</div>
								<div class="grid gap-1.5">
									<Label for={`type-${i}`}>Answer</Label>
									<select
										id={`type-${i}`}
										bind:value={q.type}
										class="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
									>
										{#each Object.entries(typeLabel) as [value, label] (value)}<option {value}>
												{label}
											</option>{/each}
									</select>
								</div>
								<div class="ml-auto flex gap-1">
									<Button
										variant="ghost"
										size="sm"
										onclick={() => move(i, -1)}
										aria-label="Move up"
									>
										↑
									</Button>
									<Button
										variant="ghost"
										size="sm"
										onclick={() => move(i, 1)}
										aria-label="Move down"
									>
										↓
									</Button>
									<Button variant="ghost" size="sm" onclick={() => questions.splice(i, 1)}>
										Remove
									</Button>
								</div>
							</div>

							<div class="grid gap-1.5">
								<Label for={`q-${i}`}>Question</Label>
								<Textarea id={`q-${i}`} bind:value={q.instructions} rows={2} />
							</div>

							{#if q.type === 'noul'}
								<div class="grid gap-3 sm:grid-cols-2">
									<div class="grid gap-1.5">
										<Label>Yes means</Label>
										<Input bind:value={q.noulTrue} placeholder="optional" />
									</div>
									<div class="grid gap-1.5">
										<Label>No means</Label>
										<Input bind:value={q.noulFalse} placeholder="optional" />
									</div>
								</div>
							{:else if q.type === 'score'}
								<div class="grid gap-1.5">
									<Label>Levels, worst to best</Label>
									{#each q.levels as _, li (li)}
										<div class="flex gap-2">
											<Input bind:value={q.levels[li]} />
											<Button variant="ghost" size="sm" onclick={() => q.levels.splice(li, 1)}>
												✕
											</Button>
										</div>
									{/each}
									<Button
										variant="outline"
										size="sm"
										class="w-fit"
										onclick={() => q.levels.push('')}
									>
										Add level
									</Button>
								</div>
							{:else}
								<div class="grid gap-1.5">
									<Label>Options (tick the ones that pass)</Label>
									{#each q.options as o, oi (oi)}
										<div class="flex items-center gap-2">
											<input type="checkbox" bind:checked={o.passing} aria-label="Passing" />
											<Input bind:value={o.key} class="w-36 font-mono text-xs" />
											<Input bind:value={o.description} placeholder="description" />
											<Button variant="ghost" size="sm" onclick={() => q.options.splice(oi, 1)}>
												✕
											</Button>
										</div>
									{/each}
									<Button
										variant="outline"
										size="sm"
										class="w-fit"
										onclick={() =>
											q.options.push({
												key: `option_${q.options.length + 1}`,
												description: '',
												passing: false
											})}
									>
										Add option
									</Button>
								</div>
							{/if}

							<div class="flex flex-wrap items-end gap-4 text-sm">
								<div class="grid gap-1.5">
									<Label for={`w-${i}`}>Weight</Label>
									<Input
										id={`w-${i}`}
										type="number"
										min="0.1"
										step="any"
										bind:value={q.weight}
										class="w-24"
									/>
								</div>
								<div class="grid gap-1.5">
									<Label for={`t-${i}`}>Pass at</Label>
									<Input
										id={`t-${i}`}
										type="number"
										min="0"
										max="1"
										step="any"
										bind:value={q.threshold}
										class="w-24"
									/>
								</div>
								<label class="flex items-center gap-2 pb-2">
									<input type="checkbox" bind:checked={q.required} /> Required
								</label>
							</div>
						</Card.Content>
					</Card.Root>
				{:else}
					<p class="text-sm text-muted-foreground">No questions yet. Add some from the library.</p>
				{/each}

				<Button variant="outline" onclick={addBlank}>Write your own question</Button>

				<div class="flex flex-wrap items-end gap-4 border-t pt-6">
					<div class="grid gap-1.5">
						<Label for="pass">Pass score</Label>
						<Input id="pass" type="number" min="0" max="100" bind:value={passScore} class="w-24" />
					</div>
					<div class="grid gap-1.5">
						<Label for="model">JEV model</Label>
						<Input id="model" bind:value={jevModel} class="w-36 font-mono text-xs" />
					</div>
					<div class="grid min-w-60 flex-1 gap-1.5">
						<Label for="log">What changed</Label>
						<Input id="log" bind:value={changelog} placeholder="optional" />
					</div>
				</div>

				<div class="flex gap-2">
					<Button type="submit" formaction="?/save" variant="outline">Save draft</Button>
					<Button type="submit" formaction="?/publish">Publish v{data.version.version}</Button>
				</div>
			</form>

			<section class="mt-14">
				<h2 class="text-sm font-medium">Library</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					Well-worded questions to start from. Edit them once added.
				</p>
				{#each themes as theme (theme)}
					<p class="mt-6 text-xs font-medium tracking-wide text-muted-foreground uppercase">
						{theme}
					</p>
					<ul class="mt-2 divide-y border-y">
						{#each data.library.filter((l) => l.theme === theme) as l (l.id)}
							<li class="flex items-start justify-between gap-4 py-3">
								<div>
									<p class="text-sm font-medium">{l.title}</p>
									<p class="mt-0.5 text-sm text-muted-foreground">{l.instructions}</p>
								</div>
								<Button
									size="sm"
									variant="secondary"
									disabled={usedLibrary.has(l.id)}
									onclick={() => addFromLibrary(l)}
								>
									{usedLibrary.has(l.id) ? 'Added' : 'Add'}
								</Button>
							</li>
						{/each}
					</ul>
				{/each}
			</section>
		{:else}
			{#if data.version.changelog}<p class="mt-4 text-sm text-muted-foreground">
					{data.version.changelog}
				</p>{/if}
			<p class="mt-2 text-sm text-muted-foreground">
				Pass score {data.version.passScore} · JEV
				<span class="font-mono">{data.version.jevModel}</span>
			</p>

			<ol class="mt-8 divide-y border-y">
				{#each data.questions as q (q.id)}
					<li class="flex items-start justify-between gap-4 py-4">
						<div>
							<p class="text-sm">{q.instructions}</p>
							<p class="mt-1 font-mono text-xs text-muted-foreground">{q.key}</p>
						</div>
						<div class="flex shrink-0 gap-2">
							<Badge variant="outline">{typeLabel[q.type]}</Badge>
							{#if q.required}<Badge variant="secondary">required</Badge>{/if}
						</div>
					</li>
				{/each}
			</ol>

			<form method="POST" action="?/newVersion" use:enhance class="mt-8">
				<Button type="submit">Start a new version</Button>
			</form>

			<details class="mt-10">
				<summary class="cursor-pointer text-sm text-muted-foreground">What JEV receives</summary>
				<pre class="mt-3 overflow-x-auto rounded-md bg-muted p-4 text-xs">{JSON.stringify(
						data.jevQuestions,
						null,
						2
					)}</pre>
			</details>
		{/if}
	</div>

	<aside class="text-sm">
		<p class="font-medium">Versions</p>
		<ul class="mt-3 space-y-1">
			{#each data.rubric.versions as v (v.id)}
				<li>
					<a
						href={resolve('/rubrics/[id]/v/[version]', {
							id: data.rubric.id,
							version: String(v.version)
						})}
						class={[
							'flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted',
							v.version === data.version.version && 'bg-muted'
						]}
					>
						<span>v{v.version}</span>
						<span class="text-xs text-muted-foreground">{v.status}</span>
					</a>
				</li>
			{/each}
		</ul>
	</aside>
</div>
