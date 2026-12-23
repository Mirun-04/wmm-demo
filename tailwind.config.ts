import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "var(--surface)",
          raised: "var(--surface-raised)",
          dark: "#17181A",
          light: "#F1F0EC",
        },
        accent: {
          DEFAULT: "var(--accent-color)",
          text: "var(--accent-text)",
          foreground: "var(--accent-on-fill)",
        },
        "status-ontrack": {
          DEFAULT: "var(--status-ontrack)",
          text: "var(--status-ontrack-text)",
        },
        "status-attention": {
          DEFAULT: "var(--status-attention)",
          text: "var(--status-attention-text)",
        },
        "status-overdue": {
          DEFAULT: "var(--status-overdue)",
          text: "var(--status-overdue-text)",
        },
        border: "var(--border-color)",
        input: "var(--border-color)",
        ring: "var(--accent-color)",
        background: "var(--surface)",
        foreground: "var(--text)",
        primary: {
          DEFAULT: "var(--accent-color)",
          foreground: "var(--accent-on-fill)",
        },
        secondary: {
          DEFAULT: "var(--surface-raised)",
          foreground: "var(--text)",
        },
        destructive: {
          DEFAULT: "var(--status-overdue)",
          foreground: "#F6F5F1",
        },
        muted: {
          DEFAULT: "var(--surface-raised)",
          foreground: "var(--text-muted)",
        },
        popover: {
          DEFAULT: "var(--surface-raised)",
          foreground: "var(--text)",
        },
        card: {
          DEFAULT: "var(--surface-raised)",
          foreground: "var(--text)",
        },
      },
      fontFamily: {
        sans: ["var(--font-public-sans)", "system-ui", "sans-serif"],
        heading: ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        panel: "16px",
        control: "12px",
        chip: "999px",
        lg: "16px",
        md: "12px",
        sm: "8px",
      },
      keyframes: {
        "menu-in": {
          from: { opacity: "0", transform: "translateY(-6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "menu-out": {
          from: { opacity: "1", transform: "translateY(0)" },
          to: { opacity: "0", transform: "translateY(-4px)" },
        },
        "palette-in": {
          from: { opacity: "0", transform: "translate(-50%, -48%)" },
          to: { opacity: "1", transform: "translate(-50%, -50%)" },
        },
        "palette-out": {
          from: { opacity: "1", transform: "translate(-50%, -50%)" },
          to: { opacity: "0", transform: "translate(-50%, -48%)" },
        },
        "overlay-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "overlay-out": {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
        "sheet-in": {
          from: { opacity: "0", transform: "translateY(14px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "sheet-out": {
          from: { opacity: "1", transform: "translateY(0)" },
          to: { opacity: "0", transform: "translateY(10px)" },
        },
      },
      animation: {
        "menu-in": "menu-in 140ms ease-out",
        "menu-out": "menu-out 120ms ease-in",
        "palette-in": "palette-in 150ms ease-out",
        "palette-out": "palette-out 120ms ease-in",
        "overlay-in": "overlay-in 140ms ease-out",
        "overlay-out": "overlay-out 120ms ease-in",
        "sheet-in": "sheet-in 150ms ease-out",
        "sheet-out": "sheet-out 120ms ease-in",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
