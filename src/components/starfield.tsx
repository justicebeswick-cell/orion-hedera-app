const stars = Array.from({ length: 54 }, (_, index) => ({
  x: (index * 37 + 11) % 97,
  y: (index * 61 + 7) % 96,
  size: 1 + (index % 4) * 0.35,
  delay: -((index * 13) % 70) / 10,
  duration: 5.8 + (index % 7) * 0.65,
}));

const constellationLines = [
  [12, 18, 22, 11], [22, 11, 31, 17], [31, 17, 39, 9], [31, 17, 36, 28],
  [64, 72, 72, 62], [72, 62, 82, 69], [82, 69, 89, 57], [72, 62, 77, 50],
] as const;

/** A deterministic, device-local night sky: no network, sensors, or motion preference changes. */
export function Starfield() {
  return (
    <div className="orion-starfield" aria-hidden="true">
      <svg className="orion-constellations" viewBox="0 0 100 100" preserveAspectRatio="none">
        {constellationLines.map(([x1, y1, x2, y2]) => (
          <line key={`${x1}-${y1}-${x2}-${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {stars.map((star, index) => (
        <span
          key={`${star.x}-${star.y}`}
          className={index % 9 === 0 ? "orion-star orion-star-bright" : "orion-star"}
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: `${star.size}px`,
            height: `${star.size}px`,
            animationDelay: `${star.delay}s`,
            animationDuration: `${star.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
