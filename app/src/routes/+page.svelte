<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '$lib/components/ui/button';
</script>

<section class="flex flex-col items-center py-28 text-center sm:py-40">
	<h1 class="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
		Know it's done before you start.
	</h1>
	<p class="mt-6 max-w-md text-lg text-balance text-muted-foreground">
		Score every ticket against your definition of done, before an agent picks it up.
	</p>
	<div class="mt-10 flex gap-3">
		<Button href={resolve('/rubrics')} size="lg">Define done</Button>
	</div>
</section>

<section class="grid gap-8 border-t py-16 text-sm sm:grid-cols-3">
	<div>
		<p class="font-medium">1. Define</p>
		<p class="mt-1 text-muted-foreground">Write what done means for your team.</p>
	</div>
	<div>
		<p class="font-medium">2. Connect</p>
		<p class="mt-1 text-muted-foreground">Link DODGate to your AI client over MCP.</p>
	</div>
	<div>
		<p class="font-medium">3. Score</p>
		<p class="mt-1 text-muted-foreground">Every ticket, epic and milestone, with what to fix.</p>
	</div>
</section>
