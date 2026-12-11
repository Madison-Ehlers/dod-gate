<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import favicon from '$lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>DODGate</title>
</svelte:head>

<div class="flex min-h-svh flex-col">
	<header class="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
		<a href={resolve('/')} class="font-semibold tracking-tight">DODGate</a>
		<a href={resolve('/rubrics')} class="text-sm text-muted-foreground hover:text-foreground">
			Definitions of done
		</a>
	</header>
	<main class="mx-auto w-full max-w-5xl flex-1 px-6">
		{@render children()}
	</main>
</div>
