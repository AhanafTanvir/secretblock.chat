/** Warm, slowly drifting glows behind the glass. */
export function Aurora({ variant }: { variant: 'lobby' | 'chat' }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      {variant === 'lobby' ? (
        <>
          <div className="absolute -top-24 -left-24 size-96 animate-drift rounded-full bg-flame/8 dark:bg-flame/12 blur-[90px] md:-top-32 md:left-1/4 md:size-[560px] md:blur-[130px]" />
          <div className="absolute -right-20 -bottom-24 size-96 animate-drift rounded-full bg-coral/8 dark:bg-coral/12 blur-[90px] [animation-delay:-8s] md:right-1/4 md:-bottom-32 md:size-[560px] md:blur-[130px]" />
        </>
      ) : (
        <>
          <div className="absolute -top-20 -right-16 size-80 animate-drift rounded-full bg-flame/7 dark:bg-flame/10 blur-[90px] md:right-1/4 md:size-[480px] md:blur-[130px]" />
          <div className="absolute bottom-12 -left-20 size-80 animate-drift rounded-full bg-coral/6 blur-[90px] [animation-delay:-8s] md:left-1/4 dark:bg-coral/8 md:size-[480px] md:blur-[130px]" />
        </>
      )}
    </div>
  );
}
