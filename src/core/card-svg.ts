import type { AgentTarget } from "../adapters/types";
import { AGENT_META } from "../adapters/types";
import type { DiffSpan } from "./diff";

export type CardThemeId = "carbon" | "slate" | "paper";
export type CardKind = "stack" | "diff";

export interface CardThemePalette {
  id: CardThemeId;
  label: string;
  bg: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  accentBg: string;
  addBg: string;
  addInk: string;
  remBg: string;
  remInk: string;
}

export const CARD_THEMES: Record<CardThemeId, CardThemePalette> = {
  carbon: {
    id: "carbon",
    label: "Carbon Dark",
    bg: "#0e0f12",
    surface: "#16181e",
    border: "#262932",
    ink: "#f3f4f7",
    muted: "#a4a8b4",
    subtle: "#707585",
    accent: "#7da8d6",
    accentBg: "#1c2734",
    addBg: "#142921",
    addInk: "#6ad19f",
    remBg: "#2d181c",
    remInk: "#ee7b8b",
  },
  slate: {
    id: "slate",
    label: "Slate Mono",
    bg: "#151922",
    surface: "#1d222e",
    border: "#2e3647",
    ink: "#eef2f8",
    muted: "#9aa6bc",
    subtle: "#6d7890",
    accent: "#88b2de",
    accentBg: "#223044",
    addBg: "#173026",
    addInk: "#71d9a8",
    remBg: "#331c22",
    remInk: "#f28393",
  },
  paper: {
    id: "paper",
    label: "Warm Paper",
    bg: "#f7f5f0",
    surface: "#ffffff",
    border: "#e3dfd6",
    ink: "#1c1c20",
    muted: "#575760",
    subtle: "#80808a",
    accent: "#3b6594",
    accentBg: "#e8eff7",
    addBg: "#e4f5ec",
    addInk: "#1d6d48",
    remBg: "#fbe8eb",
    remInk: "#a53345",
  },
};

export interface CardExportPayload {
  kind: CardKind;
  theme: CardThemeId;
  title: string;
  subtitle: string;
  agents: AgentTarget[];
  versionTag: string;
  tokenCount: number;
  evidenceSummary?: string;
  showAgents: boolean;
  showVersions: boolean;
  showTokens: boolean;
  showEvidence: boolean;
  /** Stack items for kind === "stack" */
  stackItems?: Array<{ role: string; name: string; sha: string; tokens: number }>;
  /** Diff spans for kind === "diff" */
  diffSpans?: DiffSpan[];
  diffStats?: { added: number; removed: number };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const rawLines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const raw of rawLines) {
    if (out.length >= maxLines) break;
    if (raw.length <= maxChars) {
      out.push(raw);
      continue;
    }
    let rem = raw;
    while (rem.length > maxChars && out.length < maxLines) {
      let cut = rem.lastIndexOf(" ", maxChars);
      if (cut < 12) cut = maxChars;
      out.push(rem.slice(0, cut));
      rem = rem.slice(cut).trimStart();
    }
    if (rem && out.length < maxLines) {
      out.push(rem);
    }
  }
  return out;
}

/**
 * Generates a crisp, self-contained vector SVG card for READMEs, docs, and posts.
 */
export function renderCardSvg(payload: CardExportPayload): string {
  const t = CARD_THEMES[payload.theme];
  const width = 920;
  const pad = 44;

  const metaParts: string[] = [];
  if (payload.showVersions && payload.versionTag) {
    metaParts.push(payload.versionTag);
  }
  if (payload.showTokens) {
    metaParts.push(`${payload.tokenCount.toLocaleString("en-US")} est. tokens`);
  }
  if (payload.kind === "diff" && payload.diffStats) {
    metaParts.push(`+${payload.diffStats.added} / -${payload.diffStats.removed} words`);
  }

  let bodySvg = "";
  let cursorY = 178;

  if (payload.kind === "stack") {
    const items = (payload.stackItems ?? []).slice(0, 6);
    for (const item of items) {
      const y = cursorY;
      bodySvg += `
  <rect x="${pad}" y="${y}" width="${width - pad * 2}" height="52" rx="12" fill="${t.surface}" stroke="${t.border}" />
  <text x="${pad + 18}" y="${y + 31}" font-family="Inter, -apple-system, sans-serif" font-size="14" font-weight="600" fill="${t.ink}">${escapeXml(item.name)}</text>
  <text x="${pad + 340}" y="${y + 31}" font-family="JetBrains Mono, monospace" font-size="13" fill="${t.subtle}">${escapeXml(item.role)}</text>
  <text x="${width - pad - 18}" y="${y + 31}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="13" fill="${t.muted}">${escapeXml(payload.showVersions ? `${item.sha}  ${item.tokens} tok` : `${item.tokens} tok`)}</text>`;
      cursorY += 64;
    }
  } else {
    const plainPreview = (payload.diffSpans ?? [])
      .map((s) =>
        s.type === "added"
          ? `+ ${s.value.trim()}`
          : s.type === "removed"
          ? `- ${s.value.trim()}`
          : s.value
      )
      .join(" ")
      .replace(/\s+\n/g, "\n");

    const lines = wrapLines(plainPreview, 82, 11);
    const boxHeight = Math.max(180, lines.length * 24 + 40);
    bodySvg += `
  <rect x="${pad}" y="${cursorY}" width="${width - pad * 2}" height="${boxHeight}" rx="14" fill="${t.surface}" stroke="${t.border}" />`;
    lines.forEach((line, idx) => {
      const ly = cursorY + 34 + idx * 24;
      const isAdd = line.startsWith("+ ");
      const isRem = line.startsWith("- ");
      const fill = isAdd ? t.addInk : isRem ? t.remInk : t.muted;
      bodySvg += `
  <text x="${pad + 20}" y="${ly}" font-family="JetBrains Mono, monospace" font-size="13.5" fill="${fill}">${escapeXml(line)}</text>`;
    });
    cursorY += boxHeight + 16;
  }

  let evidenceSvg = "";
  if (payload.showEvidence && payload.evidenceSummary) {
    const evLines = wrapLines(payload.evidenceSummary, 84, 2);
    const evHeight = 32 + evLines.length * 22;
    evidenceSvg = `
  <rect x="${pad}" y="${cursorY + 6}" width="${width - pad * 2}" height="${evHeight}" rx="12" fill="${t.accentBg}" />
  ${evLines
    .map(
      (line, idx) =>
        `<text x="${pad + 18}" y="${cursorY + 30 + idx * 22}" font-family="Inter, -apple-system, sans-serif" font-size="13.5" fill="${t.accent}">${escapeXml(line)}</text>`
    )
    .join("\n  ")}`;
    cursorY += evHeight + 20;
  }

  let badgesSvg = "";
  if (payload.showAgents && payload.agents.length > 0) {
    let bx = pad;
    const by = cursorY + 18;
    for (const ag of payload.agents) {
      const label = AGENT_META[ag].label;
      const bw = Math.max(76, label.length * 8.4 + 24);
      badgesSvg += `
  <rect x="${bx}" y="${by}" width="${bw}" height="30" rx="15" fill="${t.surface}" stroke="${t.border}" />
  <text x="${bx + bw / 2}" y="${by + 19}" text-anchor="middle" font-family="Inter, -apple-system, sans-serif" font-size="12.5" font-weight="500" fill="${t.ink}">${escapeXml(label)}</text>`;
      bx += bw + 10;
    }
    cursorY += 56;
  }

  const height = cursorY + 46;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" rx="22" fill="${t.bg}" />
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="21" fill="none" stroke="${t.border}" />

  <text x="${pad}" y="68" font-family="Inter, -apple-system, sans-serif" font-size="28" font-weight="600" letter-spacing="-0.5" fill="${t.ink}">${escapeXml(payload.title)}</text>
  <text x="${pad}" y="98" font-family="Inter, -apple-system, sans-serif" font-size="15" fill="${t.muted}">${escapeXml(payload.subtitle.slice(0, 92))}</text>
  <text x="${pad}" y="136" font-family="JetBrains Mono, monospace" font-size="13" fill="${t.subtle}">${escapeXml(metaParts.join("    "))}</text>

  ${bodySvg}
  ${evidenceSvg}
  ${badgesSvg}

  <g transform="translate(${width - pad - 68}, ${height - 36})">
    <svg width="16" height="16" viewBox="0 0 32 32" fill="none">
      <path d="M5.5 7.2C5.5 5.43 6.93 4 8.7 4H25.2C26.55 4 27.22 5.63 26.27 6.58L17.4 15.45C16.85 16 16.1 16.3 15.32 16.3H5.5V7.2Z" fill="${t.subtle}" />
      <path d="M26.5 24.8C26.5 26.57 25.07 28 23.3 28H6.8C5.45 28 4.78 26.37 5.73 25.42L14.6 16.55C15.15 16 15.9 15.7 16.68 15.7H26.5V24.8Z" fill="${t.subtle}" opacity="0.45" />
      <path d="M16.2 15.7H26.5V19.6L16.2 15.7Z" fill="${t.subtle}" opacity="0.22" />
    </svg>
    <text x="22" y="13" font-family="Inter, -apple-system, sans-serif" font-size="13" font-weight="600" letter-spacing="-0.2" fill="${t.subtle}">Quire</text>
  </g>
</svg>`;
}
