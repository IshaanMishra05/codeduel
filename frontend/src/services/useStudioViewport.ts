import { useLayoutEffect, useRef } from "react";

// A soft keyboard can shrink and pan the visual viewport without resizing
// the layout viewport. Keep measurements local to the mounted workspace.
export function useStudioViewport(focused: boolean, touch: boolean) {
  const studio = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!focused && !touch) return;
    const root = studio.current!;
    const source = root.querySelector(".source")!;
    const viewport = window.visualViewport;
    let frame = 0;
    let lastHeight = 0;
    function measure() {
      frame = 0;
      // Leave pinch zoom and its panning to the browser.
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;
      const height = Math.floor(viewport?.height ?? window.innerHeight);
      const top = viewport?.offsetTop ?? 0;
      root.style.setProperty("--visible-height", height + "px");
      root.style.setProperty("--visible-top", top + "px");
      if (!focused && height !== lastHeight && source.contains(document.activeElement)) {
        const box = source.getBoundingClientRect();
        if (box.top < top || box.bottom > top + height) {
          window.scrollBy({ top: box.top - top - 6, behavior: "instant" });
        }
      }
      lastHeight = height;
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    measure();
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [focused, touch]);
  return studio;
}
