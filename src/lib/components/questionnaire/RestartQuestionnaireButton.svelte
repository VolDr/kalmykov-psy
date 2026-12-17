<script lang="ts">
	let { onclick }: { onclick: () => void } = $props();
</script>

<button
	type="button"
	{onclick}
	class="min-h-11 rounded-4xl border border-[#8e826c] bg-[#f7f3e9] px-5 py-2.5 text-center text-sm font-semibold text-navy transition-colors hover:border-navy hover:bg-[#ede7d9] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-navy active:bg-[#e6decc]"
>
	Пройти заново
</button>
