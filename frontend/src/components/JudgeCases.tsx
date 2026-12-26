import { useState } from "react";
import client from "../services/api";
interface Case {
  input: string;
  expected: string;
}
export function JudgeCases({ id }: { id: string | number }) {
  const [cases, setCases] = useState<Case[] | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function open() {
    setBusy(true);
    try {
      setCases((await client.get<Case[]>("/admin/judge-cases/" + id)).data);
      setMessage("");
    } catch {
      setMessage("Could not load test suite.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    try {
      await client.put("/admin/judge-cases/" + id, cases);
      setCases(null);
      setMessage("Saved for future sessions.");
    } catch {
      setMessage("Could not save test suite.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="case-editor">
      {cases === null ? (
        <button className="secondary" disabled={busy} onClick={open}>
          Edit hidden tests
        </button>
      ) : (
        <>
          <p>
            Saving replaces the ranked suite for future matches. Use private cases.
            An empty suite removes the problem from ranked play.
          </p>
          {cases.map((c, i) => (
            <fieldset key={i}>
              <legend>Test {i + 1}</legend>
              {(["input", "expected"] as const).map((k) => (
                <label key={k}>
                  {k === "input" ? "Input" : "Expected output"}
                  <textarea
                    value={c[k]}
                    maxLength={4000}
                    onChange={(e) =>
                      setCases(
                        cases.map((v, j) =>
                          i === j ? { ...v, [k]: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </label>
              ))}
              <button onClick={() => setCases(cases.filter((_, j) => i !== j))}>
                Remove test
              </button>
            </fieldset>
          ))}
          <button
            disabled={cases.length >= 12}
            onClick={() => setCases([...cases, { input: "", expected: "" }])}
          >
            Add test
          </button>{" "}
          <button className="primary" disabled={busy} onClick={save}>
            Save suite
          </button>{" "}
          <button onClick={() => setCases(null)}>Cancel</button>
        </>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
