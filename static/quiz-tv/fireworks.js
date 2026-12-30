// Короткая серия залпов с затуханием и силой тяжести.
export function fireworks() {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const canvas = document.createElement('canvas'),
		ctx = canvas.getContext('2d');
	if (!ctx) return;
	canvas.setAttribute('aria-hidden', 'true');
	canvas.style.position = 'fixed';
	canvas.style.top = '0';
	canvas.style.left = '0';
	canvas.style.pointerEvents = 'none';
	canvas.style.zIndex = '10000';
	canvas.width = innerWidth;
	canvas.height = innerHeight;
	document.body.append(canvas);
	const start = performance.now(),
		size = Math.min(innerWidth, innerHeight);
	const particles = [];
	for (let i = 0; i < 9; i++) {
		const x = (i % 2 ? 0.72 : 0.12) * innerWidth + Math.random() * 0.16 * innerWidth,
			y = (0.14 + Math.random() * 0.48) * innerHeight;
		for (let j = 0; j < 68; j++) {
			const angle = Math.random() * Math.PI * 2,
				v = (0.09 + Math.random() * 0.24) * size;
			particles.push({
				x,
				y,
				vx: v * Math.cos(angle),
				vy: v * Math.sin(angle),
				delay: i * 0.38,
				color: ['#ffc953', '#af9aff', '#ff7b99', '#84cfff'][i % 4]
			});
		}
	}
	let frame;
	function stop() {
		cancelAnimationFrame(frame);
		canvas.remove();
	}
	function draw(now) {
		const time = (now - start) / 1000;
		if (time > 4.5) return stop();
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		for (const p of particles) {
			const t = time - p.delay;
			if (t < 0 || t > 1.3) continue;
			const x = (a) => p.x + p.vx * (1 - Math.exp(-a * 1.6)),
				y = (a) => p.y + p.vy * (1 - Math.exp(-a * 1.6)) + size * 0.18 * a * a;
			ctx.globalAlpha = 1 - t / 1.3;
			ctx.strokeStyle = p.color;
			ctx.lineWidth = Math.max(1.6, size / 380);
			ctx.beginPath();
			ctx.moveTo(x(t), y(t));
			ctx.lineTo(x(Math.max(0, t - 0.05)), y(Math.max(0, t - 0.05)));
			ctx.stroke();
		}
		frame = requestAnimationFrame(draw);
	}
	frame = requestAnimationFrame(draw);
	return stop;
}
