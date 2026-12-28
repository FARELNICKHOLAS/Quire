import { useEffect, useRef } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { findVariableSpans } from "../../core/variables";

interface MarkdownEditorProps {
  value: string;
  readOnly?: boolean;
  filledVars?: Record<string, string>;
  onChange?: (next: string) => void;
}

const adaptiveHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: "var(--color-text-primary)", fontWeight: "600" },
  { tag: tags.strong, color: "var(--color-text-primary)", fontWeight: "600" },
  { tag: tags.emphasis, color: "var(--color-text-secondary)", fontStyle: "italic" },
  { tag: tags.link, color: "var(--color-accent-ink)", textDecoration: "underline" },
  { tag: tags.url, color: "var(--color-accent-ink)" },
  { tag: tags.monospace, color: "var(--color-accent-ink)" },
  { tag: tags.quote, color: "var(--color-text-secondary)", fontStyle: "italic" },
  { tag: tags.meta, color: "var(--color-text-tertiary)" },
  { tag: tags.comment, color: "var(--color-text-tertiary)" },
  { tag: tags.propertyName, color: "var(--color-accent-ink)" },
  { tag: tags.string, color: "var(--color-ok-ink)" },
  { tag: tags.list, color: "var(--color-text-tertiary)" },
  { tag: tags.contentSeparator, color: "var(--color-border-strong)" },
]);

function buildVariableDecorations(
  view: EditorView,
  filledVars: Record<string, string>
): DecorationSet {
  const docText = view.state.doc.toString();
  const spans = findVariableSpans(docText);
  const ranges = spans.map((span) => {
    const isFilled = Boolean(filledVars[span.name]?.trim());
    return Decoration.mark({
      class: isFilled ? "cm-quire-var-filled" : "cm-quire-var",
      attributes: {
        title: isFilled
          ? `{{${span.name}}} = ${filledVars[span.name]}`
          : `Fill {{${span.name}}} in Stacks`,
      },
    }).range(span.from, span.to);
  });
  return Decoration.set(ranges, true);
}

function createVarPlugin(filledVarsRef: React.RefObject<Record<string, string>>) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildVariableDecorations(view, filledVarsRef.current);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || update.transactions.length > 0) {
          this.decorations = buildVariableDecorations(update.view, filledVarsRef.current);
        }
      }
    },
    {
      decorations: (v) => v.decorations,
    }
  );
}

export function MarkdownEditor({
  value,
  readOnly = false,
  filledVars = {},
  onChange,
}: MarkdownEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const readOnlyCompartment = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const filledVarsRef = useRef(filledVars);

  onChangeRef.current = onChange;
  filledVarsRef.current = filledVars;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const startState = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        markdown(),
        syntaxHighlighting(adaptiveHighlightStyle),
        EditorView.lineWrapping,
        readOnlyCompartment.current.of([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
        createVarPlugin(filledVarsRef),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && onChangeRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.theme({
          "&": {
            color: "var(--color-text-primary)",
            backgroundColor: "transparent",
            minHeight: "420px",
          },
          ".cm-content": {
            padding: "0 20px 36px 4px",
            maxWidth: "74ch",
          },
        }),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: container,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartment.current.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({});
  }, [filledVars]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden rounded-2xl bg-[var(--color-bg-surface)]"
      data-testid="markdown-editor"
    />
  );
}
