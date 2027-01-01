// Draws balls that tumble in a round drum, like in a lottery. It knows nothing about players or the draw itself.
// Positions are measured from the center in units of the drum's radius, so the drum can have any size.

const BALL = 0.17;
const GRAVITY = 6;
const STEP_S = 1 / 120;
const BOUNCE = 0.8;
// How long the balls take to come to rest.
const SETTLE_S = 3;

export function createDrum(element) {
  let balls = [];
  let mixing = false;
  let frame = null;

  function step() {
    for (const ball of balls) {
      // A jet of air throws up the balls that fall to the bottom.
      if (mixing && ball.y > 0.5) {
        ball.vx = Math.random() * 4 - 2;
        ball.vy = -3 - Math.random() * 2;
      }
      ball.vy += GRAVITY * STEP_S;
      ball.x += ball.vx * STEP_S;
      ball.y += ball.vy * STEP_S;
    }
    balls.forEach((ball, i) => balls.slice(i + 1).forEach((other) => collide(ball, other)));
    balls.forEach(keepInside);
  }

  function draw() {
    for (const { node, x, y } of balls) {
      node.style.left = `${50 + x * 50}%`;
      node.style.top = `${50 + y * 50}%`;
    }
  }

  // Moves the balls until they rest after the mixing has stopped.
  function run() {
    cancelAnimationFrame(frame);
    let before = performance.now();
    let rest = SETTLE_S;
    const tick = (now) => {
      // A slow frame is cut short, so that the balls do not jump.
      const passed = Math.min(Math.max(now - before, 0) / 1000, 0.05);
      before = now;
      for (let t = 0; t < passed; t += STEP_S) step();
      draw();
      rest = mixing ? SETTLE_S : rest - passed;
      if (rest > 0) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  return {
    // Puts in one ball per color, at rest unless the drum is mixing.
    fill(colors) {
      balls = colors.map((color, i) => {
        const node = document.createElement('span');
        node.className = 'ball';
        node.style.setProperty('--color', color);
        return { node, color, x: (i % 4) * 0.36 - 0.54, y: i < 4 ? 0.3 : -0.1, vx: 0, vy: 0 };
      });
      element.replaceChildren(...balls.map(({ node }) => node));
      if (!mixing) for (let t = 0; t < SETTLE_S; t += STEP_S) step();
      draw();
    },
    mix() {
      mixing = true;
      run();
    },
    stop() {
      mixing = false;
    },
    isEmpty: () => balls.length === 0,
    // Takes the ball of a color out of the drum and returns its element, which stays where it was.
    release(color) {
      const ball = balls.find((other) => other.color === color);
      balls = balls.filter((other) => other !== ball);
      return ball.node;
    },
  };
}

function keepInside(ball) {
  const distance = Math.hypot(ball.x, ball.y);
  const most = 1 - BALL;
  if (distance <= most) return;
  const nx = ball.x / distance;
  const ny = ball.y / distance;
  const outward = ball.vx * nx + ball.vy * ny;
  ball.x = nx * most;
  ball.y = ny * most;
  if (outward <= 0) return;
  ball.vx -= (1 + BOUNCE) * outward * nx;
  ball.vy -= (1 + BOUNCE) * outward * ny;
}

// Pushes two overlapping balls apart and swaps their speeds along the line between them.
function collide(a, b) {
  const distance = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
  const overlap = 2 * BALL - distance;
  if (overlap <= 0) return;
  const nx = (b.x - a.x) / distance;
  const ny = (b.y - a.y) / distance;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  const push = Math.max(closing, 0) * (1 + BOUNCE) / 2;
  for (const [ball, sign] of [[a, -1], [b, 1]]) {
    ball.x += sign * nx * overlap / 2;
    ball.y += sign * ny * overlap / 2;
    ball.vx += sign * nx * push;
    ball.vy += sign * ny * push;
  }
}

// Drops a released ball through the bottom of the drum into the slot, where it bounces. Resolves after it lands.
export function drop(node, drum, slot, duration) {
  const center = (element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2, size: width };
  };
  const [from, to, hole] = [center(node), center(slot), center(drum)];
  const exit = { x: hole.x, y: hole.y + hole.size / 2 };
  const at = (t) => {
    if (t < 0.3) {
      const u = t / 0.3;
      return { x: from.x + (exit.x - from.x) * u, y: from.y + (exit.y - from.y) * u * u, scale: 1 };
    }
    const u = Math.min((t - 0.3) / 0.45, 1);
    const v = Math.max((t - 0.75) / 0.25, 0);
    const bounce = 18 * 4 * v * (1 - v);
    return { x: exit.x + (to.x - exit.x) * u, y: exit.y + (to.y - exit.y) * u * u - bounce, scale: 1 + (to.size / from.size - 1) * u };
  };
  const frames = Array.from({ length: 41 }, (_, i) => {
    const { x, y, scale } = at(i / 40);
    return { transform: `translate(${x - from.x}px, ${y - from.y}px) translate(-50%, -50%) scale(${scale})` };
  });
  return node.animate(frames, { duration, fill: 'forwards' }).finished;
}
