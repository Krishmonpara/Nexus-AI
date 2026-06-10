"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body style={{ background: "#171717", color: "#f9fafb", fontFamily: "monospace", padding: "2rem" }}>
        <h1 style={{ color: "#ef4444", marginBottom: "1rem" }}>NEXUS — Runtime Error</h1>
        <pre
          style={{
            background: "#262626",
            border: "1px solid #3f3f46",
            borderRadius: "8px",
            padding: "1rem",
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
            color: "#fca5a5",
            fontSize: "0.8rem",
          }}
        >
          {error?.message ?? "Unknown error"}
          {"\n\n"}
          {error?.stack ?? ""}
        </pre>
        {error?.digest && (
          <p style={{ color: "#6b7280", marginTop: "0.5rem", fontSize: "0.75rem" }}>
            Digest: {error.digest}
          </p>
        )}
        <button
          onClick={reset}
          style={{
            marginTop: "1.5rem",
            padding: "0.5rem 1.5rem",
            background: "#ef4444",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontFamily: "monospace",
          }}
        >
          Try Again
        </button>
      </body>
    </html>
  );
}
