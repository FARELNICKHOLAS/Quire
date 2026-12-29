import type { AgentTarget } from "../../adapters/types";

interface AgentLogoProps {
  agent: AgentTarget;
  size?: number;
  className?: string;
  monochrome?: boolean;
}

/**
 * Official brand palette for each AI tool:
 * - Claude: Anthropic Terracotta (#D97757)
 * - Codex: OpenAI Emerald (#10A37F)
 * - Antigravity: Google/Antigravity Electric Blue (#4285F4) + Cyan lift (#38BDF8)
 * - Cursor: Signature 3D monochrome shaded isometric cube (adapts cleanly to dark/light)
 */
export const AGENT_BRAND_COLOR: Record<AgentTarget, string> = {
  claude: "#D97757",
  codex: "#10A37F",
  agy: "#4285F4",
  cursor: "currentColor",
};

/**
 * Pure SVG vector shapes (24x24 viewBox) for Claude, Codex (OpenAI), Antigravity, and Cursor
 * rendered in their authentic brand colors by default.
 */
export function AgentLogoInner({
  agent,
  monochrome = false,
}: {
  agent: AgentTarget;
  monochrome?: boolean;
}) {
  if (agent === "claude") {
    return (
      <path
        d="M12 2.2c.55 0 .95.42 1.02.97l.62 4.86 3.55-3.4c.4-.38 1.04-.36 1.42.04.38.4.36 1.04-.04 1.42l-3.48 3.33 4.84.56c.55.06.95.55.89 1.1-.06.55-.55.95-1.1.89l-4.78-.55 3.12 3.74c.35.42.3 1.05-.13 1.4-.42.35-1.05.3-1.4-.13l-3.08-3.68-.44 4.86c-.05.55-.54.96-1.09.91-.55-.05-.96-.54-.91-1.09l.44-4.82-3.7 3.17c-.42.36-1.05.31-1.41-.11-.36-.42-.31-1.05.11-1.41l3.65-3.12-4.85-.38c-.55-.04-.96-.52-.92-1.07.04-.55.52-.96 1.07-.92l4.84.38-3.25-3.62c-.37-.41-.34-1.04.07-1.41.41-.37 1.04-.34 1.41.07l3.2 3.56.34-4.87c.04-.55.51-.97 1.06-.93l.14.01Z"
        fill={monochrome ? "currentColor" : "#D97757"}
      />
    );
  }

  if (agent === "codex") {
    return (
      <path
        d="M21.05 9.88a4.96 4.96 0 0 0-.43-4.08 5.02 5.02 0 0 0-5.4-2.4A4.96 4.96 0 0 0 11.48 1.7a5.02 5.02 0 0 0-4.79 3.47 4.96 4.96 0 0 0-3.32 2.41 5.02 5.02 0 0 0 .62 5.88 4.96 4.96 0 0 0 .43 4.08 5.02 5.02 0 0 0 5.4 2.4 4.96 4.96 0 0 0 3.74 1.68 5.02 5.02 0 0 0 4.79-3.47 4.96 4.96 0 0 0 3.32-2.41 5.02 5.02 0 0 0-.62-5.86Zm-7.49 10.42a3.72 3.72 0 0 1-2.4-.87l.12-.07 3.98-2.3a.65.65 0 0 0 .33-.56v-5.61l1.68.97a.06.06 0 0 1 .03.05v4.65a3.75 3.75 0 0 1-3.74 3.74Zm-8.04-3.43a3.72 3.72 0 0 1-.45-2.51l.12.07 3.98 2.3a.65.65 0 0 0 .65 0l4.86-2.81v1.94a.06.06 0 0 1-.03.05l-4.02 2.32a3.75 3.75 0 0 1-5.11-1.36Zm-1.04-8.68a3.72 3.72 0 0 1 1.95-1.64v4.73a.65.65 0 0 0 .32.56l4.86 2.81-1.68.97a.06.06 0 0 1-.06 0L5.85 13.3a3.75 3.75 0 0 1-1.37-5.11Zm13.84 3.22-4.86-2.81 1.68-.97a.06.06 0 0 1 .06 0l4.02 2.32a3.74 3.74 0 0 1-.58 6.75v-4.73a.65.65 0 0 0-.32-.56Zm1.67-2.52-.12-.07-3.98-2.3a.65.65 0 0 0-.65 0l-4.86 2.81V7.39a.06.06 0 0 1 .03-.05l4.02-2.32a3.74 3.74 0 0 1 5.56 3.87Zm-10.52 3.46-1.68-.97a.06.06 0 0 1-.03-.05V6.68a3.74 3.74 0 0 1 6.14-2.87l-.12.07-3.98 2.3a.65.65 0 0 0-.33.56v5.61Zm.91-1.97 2.16-1.25 2.17 1.25v2.5l-2.17 1.25-2.16-1.25v-2.5Z"
        fill={monochrome ? "currentColor" : "#10A37F"}
      />
    );
  }

  if (agent === "agy") {
    return (
      <>
        <path
          d="M10.45 3.6C11.12 2.25 12.88 2.25 13.55 3.6L21.3 19.35C21.86 20.49 21.03 21.8 19.76 21.8H16.5C15.84 21.8 15.25 21.41 14.98 20.81L12 14.15L9.02 20.81C8.75 21.41 8.16 21.8 7.5 21.8H4.24C2.97 21.8 2.14 20.49 2.7 19.35L10.45 3.6Z"
          fill={monochrome ? "currentColor" : "#4285F4"}
        />
        <path
          d="M9.1 17.4C10.8 16.25 13.2 16.25 14.9 17.4L13.75 19.7C12.7 19.12 11.3 19.12 10.25 19.7L9.1 17.4Z"
          fill={monochrome ? "currentColor" : "#38BDF8"}
          opacity={monochrome ? 0.46 : 0.92}
        />
      </>
    );
  }

  // Cursor — iconic 3D monochrome faceted cube (light/dark adaptive via currentColor)
  return (
    <>
      <path d="M12 2L20.8 7.08L12 12.16L3.2 7.08L12 2Z" fill="currentColor" />
      <path
        d="M20.8 7.08V17.24L12 22.32V12.16L20.8 7.08Z"
        fill="currentColor"
        opacity="0.62"
      />
      <path
        d="M3.2 7.08L12 12.16V22.32L3.2 17.24V7.08Z"
        fill="currentColor"
        opacity="0.34"
      />
      <path d="M12 12.16L20.8 7.08L12 22.32V12.16Z" fill="currentColor" opacity="0.24" />
    </>
  );
}

export function AgentLogo({
  agent,
  size = 15,
  className = "",
  monochrome = false,
}: AgentLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <AgentLogoInner agent={agent} monochrome={monochrome} />
    </svg>
  );
}

/**
 * Helper for embedding an AgentLogo directly inside parent <svg> diagrams.
 */
export function AgentLogoSvgNode({
  agent,
  x,
  y,
  size = 16,
  color = "currentColor",
  monochrome = false,
}: {
  agent: AgentTarget;
  x: number;
  y: number;
  size?: number;
  color?: string;
  monochrome?: boolean;
}) {
  const scale = size / 24;
  return (
    <g
      transform={`translate(${x}, ${y}) scale(${scale})`}
      style={{ color }}
      aria-hidden="true"
    >
      <AgentLogoInner agent={agent} monochrome={monochrome} />
    </g>
  );
}
