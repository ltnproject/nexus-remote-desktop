/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "#0B1020",
        panel: "#141B2D",
        "panel-2": "#101728",
        line: "#1F2937",
        accent: { DEFAULT: "#6366F1", soft: "#818CF8", dim: "#4338CA" },
        ok: "#34D399",
        danger: "#F87171",
        ink: "#E7EAF3",
        muted: "#8B95AC",
      },
      borderRadius: { xl2: "1.25rem" },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 0 rgba(255,255,255,0.03) inset, 0 20px 50px -30px rgba(0,0,0,0.9)",
        glow: "0 0 0 1px rgba(99,102,241,0.35), 0 10px 40px -12px rgba(99,102,241,0.55)",
      },
      keyframes: {
        pulseDot: {
          "0%,100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.45", transform: "scale(0.82)" },
        },
        rise: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        pulseDot: "pulseDot 2.4s ease-in-out infinite",
        rise: "rise 0.28s ease-out both",
      },
    },
  },
  plugins: [],
};
