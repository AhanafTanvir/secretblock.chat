/** Blurred indigo and teal glows behind the glass. */
export function Aurora({ variant }: { variant: 'lobby' | 'chat' }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      {variant === 'lobby' ? (
        <>
          <div className="absolute -top-24 -left-24 size-80 rounded-full bg-indigo-glow/60 blur-[100px] md:-top-32 md:left-1/4 md:size-[520px] md:bg-indigo-glow/55 md:blur-[140px]" />
          <div className="absolute -right-20 -bottom-24 size-80 rounded-full bg-teal-glow/45 blur-[110px] md:right-1/4 md:-bottom-32 md:size-[520px] md:bg-teal-glow/40 md:blur-[140px]" />
          <div className="absolute top-1/2 left-1/2 size-72 -translate-1/2 rounded-full bg-iris/15 blur-[120px] md:size-[420px] md:blur-[150px]" />
        </>
      ) : (
        <>
          <div className="absolute -top-20 -right-16 size-72 rounded-full bg-indigo-glow/55 blur-[100px] md:right-1/4 md:size-[440px] md:blur-[140px]" />
          <div className="absolute bottom-12 -left-20 size-72 rounded-full bg-teal-glow/40 blur-[110px] md:left-1/4 md:size-[440px] md:blur-[140px]" />
        </>
      )}
    </div>
  );
}
