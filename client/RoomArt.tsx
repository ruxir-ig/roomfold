// Small landscape illustrations give each room the same visual cue in both views.
const palettes: Record<string, string[]> = {
  cedar: ["#ccebe8", "#fff4c0", "#8ab9ac", "#559184", "#185e59"],
  birch: ["#e1e6fa", "#ffffff", "#b3c4ed", "#7b93cc", "#48659e"],
  maple: ["#ffdfcd", "#fff5d0", "#efad86", "#dd7859", "#ad4235"],
  fern: ["#e6efcb", "#fffde5", "#b2cd8e", "#75a66d", "#38644b"],
  willow: ["#ffedc9", "#fffdf2", "#e3c77f", "#c89842", "#935c27"],
  aspen: ["#d6e8ff", "#fffdf1", "#a4c5ef", "#5f8fce", "#2a5689"],
};

export function RoomArt({ roomId }: { roomId: string }) {
  const [sky, sun, far, near, foreground] = palettes[roomId];
  const pine = ["cedar", "aspen", "birch"].includes(roomId);
  return (
    <svg className="room-art" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" fill={sky} />
      <circle cx={pine ? 43 : 22} cy={pine ? 18 : 21} r="10" fill={sun} />
      {pine ? (
        <>
          <path d="M0 34 17 16 34 34 52 21 64 30V64H0Z" fill={far} />
          <path d="m10 24 7 -8 8 9 -6 -3 -3 3 -2 -3z" fill={sun} />
          <path d="M0 30Q23 48 36 40T64 34V64H0Z" fill={near} />
          <path d="M0 50Q24 37 64 55V64H0Z" fill={foreground} />
          {[9, 20, 31, 55].map((x, i) => (
            <path
              key={x}
              transform={`translate(${x} 53) scale(${[0.62, 1, 0.48, 0.72][i]})`}
              d="M0 -32 -6 -19 -3 -19 -9 -8 -5 -8 -11 1 11 1 5 -8 9 -8 3 -19 6 -19Z"
              fill={foreground}
            />
          ))}
        </>
      ) : (
        <>
          <path d="M0 33Q20 17 42 36T64 24V64H0Z" fill={far} />
          <path d="M0 39Q23 52 42 39T64 32V64H0Z" fill={near} />
          <path d="M0 59Q22 43 64 47V64H0Z" fill={foreground} />
          <path d="M0 44Q14 40 32 48T64 57V64H0Z" fill={near} />
          <g fill={foreground}>
            <path d="M44 52V28h3v24zM12 54V39h2v15z" />
            <ellipse cx="45" cy="28" rx="10" ry="15" />
            <circle cx="13" cy="38" r="6" />
          </g>
          <path d="M45 43V25m0 9 5-6m-5 3-4-5" stroke={near} strokeWidth="1.5" fill="none" />
        </>
      )}
    </svg>
  );
}
