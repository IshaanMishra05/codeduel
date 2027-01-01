import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Play, RotateCw } from "lucide-react";
import client from "../services/api";
import { fingerprint, readReceipt, saveReceipt } from "../services/submissions";
import { useAuthStore } from "../store";

type Attempt = {
  source: string;
  phase: "sending" | "pending" | "retry" | "done";
  message: string;
};

export function SubmissionControls({
  scope,
  path,
  source,
  language,
  enabled,
  refreshJudge,
}: {
  scope: string;
  path: string;
  source: string;
  language: string;
  enabled: boolean;
  refreshJudge: () => void;
}) {
  const player = useAuthStore((s) => s.user?.id);
  const [initial] = useState(() => ({ source, receipt: readReceipt(scope) }));
  const [restoring, setRestoring] = useState(!!initial.receipt);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    const receipt = initial.receipt;
    if (receipt) {
      fingerprint(initial.source)
        .then((hash) => {
          if (live && hash === receipt.fingerprint)
            setAttempt({
              source: initial.source,
              phase: "retry",
              message: "Last submission unconfirmed.",
            });
        })
        .catch(() => {
          if (live)
            setAttempt({
              source: initial.source,
              phase: "done",
              message: "Could not verify the saved request.",
            });
        })
        .finally(() => {
          if (live) setRestoring(false);
        });
    }
    return () => {
      live = false;
      active.current?.abort();
    };
  }, [initial]);

  const busy = attempt?.phase === "sending";
  const current = attempt?.source === source ? attempt : null;
  const pending = current?.phase === "pending";
  const retry = current?.phase === "retry" || pending;
  const message = current?.message ?? (busy ? "Judging previous draft…" : "");
  const disabled =
    !player || restoring || busy || (!enabled && !pending) || !source.trim();

  async function submit() {
    if (disabled || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    let sentId: string | undefined;
    const show = (phase: Attempt["phase"], message: string) =>
      setAttempt({ source, phase, message });
    show("sending", retry ? "Checking submission…" : "Judging…");
    try {
      const hash = await fingerprint(source);
      // Hashing is asynchronous. Never dispatch under a newly switched account.
      if (controller.signal.aborted || useAuthStore.getState().user?.id !== player)
        return;
      const previous = retry ? readReceipt(scope) : null;
      if (retry && previous?.fingerprint !== hash) {
        show("done", "Retry expired. Submit again to start a new attempt.");
        return;
      }
      const receipt = previous ?? {
        requestId: crypto.randomUUID(),
        fingerprint: hash,
        expires: Date.now() + 86_400_000,
      };
      sentId = receipt.requestId;
      saveReceipt(scope, receipt);
      const { data } = await client.post<{ verdict: string }>(
        path,
        { requestId: receipt.requestId, source, language },
        { timeout: 50000, signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      if (data.verdict === "PENDING") {
        show("pending", "Pending · the judge is still working.");
        return;
      }
      const result = data.verdict.replaceAll("_", " ");
      saveReceipt(scope, null);
      if (result === "JUDGE ERROR") refreshJudge();
      show("done", result === "JUDGE ERROR" ? "Judge failed. Submit again for a new run." : result);
    } catch (error) {
      const code = isAxiosError(error) ? error.response?.status : undefined;
      // A rejected initial request never reached the judge. Session refresh
      // can unmount this editor before the Axios rejection reaches us.
      if (code === 401 || code === 412) {
        if (!retry && sentId && readReceipt(scope)?.requestId === sentId)
          saveReceipt(scope, null);
        return;
      }
      if (controller.signal.aborted) return;
      if (!sentId) {
        show("done", "Could not prepare the submission. Use a secure browser connection.");
        return;
      }
      if (code === 400 || code === 503) refreshJudge();
      const temporary = !code || code >= 500 || code === 408 || code === 429;
      if (temporary && readReceipt(scope)) {
        show(
          "retry",
          code === 503
            ? "Judge unavailable. Retry when it reconnects."
            : code === 429
              ? "Judge busy or limit reached. Wait a minute and retry."
              : "No verdict received. Retry uses the same request ID.",
        );
        return;
      }
      saveReceipt(scope, null);
      const conflict = path.includes("practice")
        ? "Test suite unavailable or request ID in use."
        : "Match closed or request ID in use.";
      show("done", code === 409 ? conflict : "Submission rejected. Check your code and language.");
    } finally {
      active.current = null;
    }
  }

  const Icon = retry ? RotateCw : Play;
  return (
    <div className="judge-controls">
      <button className="primary" disabled={disabled} aria-busy={busy} onClick={submit}>
        <Icon size={14} aria-hidden="true" />
        {busy
          ? "Judging…"
          : pending
            ? "Check verdict"
            : retry
              ? "Retry submission"
              : "Submit solution"}
      </button>
      <output data-verdict={message} data-phase={current?.phase} aria-live="polite">
        {message}
      </output>
    </div>
  );
}
