import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/java/register.js";
import "monaco-editor/languages/definitions/python/register.js";
import "monaco-editor/languages/definitions/cpp/register.js";
import Worker from "monaco-editor/editor/editor.worker?worker";
self.MonacoEnvironment = { getWorker: () => new Worker() };
loader.config({ monaco });
monaco.editor.defineTheme("codeduel", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "C3A8FF" },
    { token: "number", foreground: "FF9671" },
    { token: "string", foreground: "C4F56A" },
    { token: "comment", foreground: "8C94B1" },
    { token: "type", foreground: "7DD3FC" },
  ],
  colors: {
    "editor.background": "#16161D",
    "editor.foreground": "#F3F2F6",
    "editor.lineHighlightBackground": "#20202A",
    "editorCursor.foreground": "#C9B2FF",
    "editorLineNumber.foreground": "#7B798C",
    "editorLineNumber.activeForeground": "#D2BDF9",
    "editor.selectionBackground": "#524271",
    "editor.inactiveSelectionBackground": "#353043",
  },
});
export default function CodeEditor({
  value,
  language,
  onChange,
}: {
  value: string;
  language: string;
  onChange: (v: string) => void;
}) {
  return (
    <Editor
      height="var(--editor-height, 52vh)"
      theme="codeduel"
      language={language}
      value={value}
      onChange={(v) => onChange(v ?? "")}
      options={{
        minimap: { enabled: false },
        fontSize: 14,
        fontFamily: '"JetBrains Mono", monospace',
        lineHeight: 24,
        padding: { top: 18, bottom: 12 },
        lineNumbersMinChars: 3,
        renderLineHighlight: "all",
        wordWrap: "on",
        automaticLayout: true,
        scrollBeyondLastLine: false,
        tabSize: 4,
        ariaLabel: "Solution editor",
        accessibilitySupport: "auto",
      }}
    />
  );
}
