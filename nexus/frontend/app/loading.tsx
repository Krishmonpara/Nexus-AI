export default function RootLoading() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="space-y-2 text-center">
        <div className="flex items-center gap-2 justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-bounce [animation-delay:-0.3s]" />
          <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-bounce [animation-delay:-0.15s]" />
          <div className="w-1.5 h-1.5 rounded-full bg-nexus-accent animate-bounce" />
        </div>
        <div className="text-[10px] font-mono tracking-widest text-white/25 uppercase">Loading</div>
      </div>
    </div>
  );
}
