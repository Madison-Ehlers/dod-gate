<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<div class="py-12">
	<h1 class="text-2xl font-semibold tracking-tight">Definitions of done</h1>

	<form method="POST" action="?/create" use:enhance class="mt-8 flex max-w-md gap-2">
		<Input name="name" placeholder="e.g. Agent-ready feature" required aria-label="Name" />
		<Button type="submit">Create</Button>
	</form>
	{#if form?.error}<p class="mt-2 text-sm text-destructive">{form.error}</p>{/if}

	<ul class="mt-10 divide-y border-y">
		{#each data.rubrics as r (r.id)}
			{@const latest = r.draft ?? r.published}
			<li>
				<a
					href={resolve('/rubrics/[id]/v/[version]', {
						id: r.id,
						version: String((r.published ?? latest)?.version ?? 1)
					})}
					class="flex items-center justify-between py-4 hover:bg-muted/40"
				>
					<span class="font-medium">{r.name}</span>
					<span class="flex gap-2">
						{#if r.published}<Badge variant="secondary">v{r.published.version} live</Badge>{/if}
						{#if r.draft}<Badge variant="outline">v{r.draft.version} draft</Badge>{/if}
					</span>
				</a>
			</li>
		{:else}
			<li class="py-10 text-center text-sm text-muted-foreground">
				Nothing yet. Name your first one above.
			</li>
		{/each}
	</ul>
</div>
