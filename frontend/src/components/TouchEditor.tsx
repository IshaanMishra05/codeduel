import { useRef } from "react";

export function TouchEditor({
  value,
  language,
  onChange,
}: {
  value: string;
  language: string;
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const keys = ["Indent", "()", "[]", "{}", language === "python" ? ":" : ";", "="];

  function insert(key: string) {
    const input = field.current!;
    const { selectionStart: start, selectionEnd: end } = input;
    const selected = input.value.slice(start, end);
    const pair = key.length === 2;
    const prefix = key === "Indent" ? "    " : key[0];
    const replacement = prefix + selected + (pair ? key[1] : "");
    input.focus({ preventScroll: true });
    input.setRangeText(replacement, start, end);
    input.setSelectionRange(start + prefix.length, end + prefix.length);
    onChange(input.value);
  }

  return (
    <>
      <textarea
        className="code-input"
        ref={field}
        aria-label="Solution editor"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="code-keys" role="group" aria-label="Code shortcuts">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => insert(key)}
          >
            {key}
          </button>
        ))}
      </div>
    </>
  );
}
