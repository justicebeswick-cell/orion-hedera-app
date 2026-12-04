// Seeded noise keeps hydration stable without placing stars on a repeating grid.
let seed = 48271;
function noise() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
const stars = Array.from({ length: 78 }, (_, index) => {
  const clustered = index % 5 === 0;
  const x = clustered ? 73 + (noise() + noise() - 1) * 30 : 2 + noise() * 96;
  const y = clustered ? 24 + (noise() + noise() - 1) * 32 : 2 + noise() * 96;
  return {
    x, y,
    size: .55 + Math.pow(noise(), 2.8) * 1.7,
    delay: -noise() * 24,
    duration: 7 + noise() * 12,
    brightness: .25 + noise() * .55,
    bright: index % 17 === 0,
  };
});

const constellationPairs = [[5, 21], [21, 38], [38, 55], [21, 72]] as const;

/** A deterministic, device-local night sky: no network, sensors, or motion preference changes. */
export function Starfield() {
  return (
    <div className="orion-starfield" aria-hidden="true">
      <svg className="orion-constellations" viewBox="0 0 100 100" preserveAspectRatio="none">
        {constellationPairs.map(([from, to]) => {
          const start = stars[from];
          const end = stars[to];
          if (!start || !end) return null;
          return <line key={`${from}-${to}`} x1={start.x} y1={start.y} x2={end.x} y2={end.y} vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      {stars.map((star, index) => (
        <span
          key={`${star.x}-${star.y}`}
          className={star.bright ? "orion-star orion-star-bright" : "orion-star"}
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: `${star.size}px`,
            height: `${star.size}px`,
            animationDelay: `${star.delay}s`,
            animationDuration: `${star.duration}s`,
            opacity: star.brightness,
          }}
        />
      ))}
    </div>
  );
}
