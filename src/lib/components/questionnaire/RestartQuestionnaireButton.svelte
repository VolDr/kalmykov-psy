<script lang="ts">
	import Button from '../ui/Button.svelte';

	let { onclick }: { onclick: () => void } = $props();
</script>

<Button
	type="button"
	variant="secondary"
	{onclick}
	class="bg-primary text-primary-foreground outline-none hover:bg-primary-light hover:text-navy focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-navy"
>
	Пройти заново
</Button>
