/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Ported from the cctv-Scanning-main "VES" enterprise design tokens
        // (src/app/globals.css) so this dashboard keeps the same visual identity.
        app: "#0E1116",
        surface: "#161B22",
        elevated: "#1D232D",
        hover: "#2A3340",
        border: { subtle: "#232B35", DEFAULT: "#353F4B" },
        text: { primary: "#ECE8E1", secondary: "#B7B1A8" },
        copper: "#C47B3A",
        success: "#2FA66A",
        warning: "#D9A441",
        danger: "#B94949",
      },
      fontFamily: {
        sans: ["Inter", "IBM Plex Sans", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
    },
  },
  plugins: [],
};
