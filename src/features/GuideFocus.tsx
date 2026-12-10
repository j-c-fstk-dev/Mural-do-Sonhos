import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const focusable =
  'button:not(:disabled), a[href], input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';

function isolate(allowed: HTMLElement[]) {
  const path = new Set<HTMLElement>(allowed);
  for (const root of allowed) {
    for (let parent = root.parentElement; parent; parent = parent.parentElement)
      path.add(parent);
  }
  const locked: HTMLElement[] = [];
  function visit(parent: HTMLElement) {
    if (allowed.includes(parent)) return;
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement)) continue;
      if (path.has(child)) visit(child);
      else if (!child.inert) {
        child.inert = true;
        locked.push(child);
      }
    }
  }
  visit(document.body);
  return () => {
    for (const child of locked) child.inert = false;
  };
}

function visibleTarget(selector: string) {
  return [...document.querySelectorAll<HTMLElement>(selector)].find(
    (element) =>
      element.getClientRects().length && !element.closest("[hidden]"),
  );
}

export function GuideFocus({
  targets,
  hidden = false,
  onClose,
  children,
}: {
  targets: string | null;
  hidden?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const spotlight = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    if (hidden) return;
    const host = layer.current!;
    const hole = spotlight.current!;
    const dialog = panel.current!;
    const previousFocus = document.activeElement;
    const viewport = window.visualViewport;
    let target: HTMLElement | undefined;
    let restore = () => {};
    let frame = 0;
    let needsIsolation = true;
    const size = new ResizeObserver(schedule);
    size.observe(dialog);

    function render() {
      frame = 0;
      const next = targets ? visibleTarget(targets) : undefined;
      if (next !== target) {
        needsIsolation = true;
        if (target) {
          target.removeAttribute("data-guide-active");
          size.unobserve(target);
        }
        target = next;
        if (target) {
          target.setAttribute("data-guide-active", "true");
          target.scrollIntoView({ block: "nearest", inline: "nearest" });
          size.observe(target);
        }
      }
      // The editor can insert new controls while a step is active.
      if (needsIsolation) {
        restore();
        restore = isolate(target ? [host, target] : [host]);
        needsIsolation = false;
      }

      const vx = viewport?.offsetLeft ?? 0;
      const vy = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? window.innerWidth;
      const height = viewport?.height ?? window.innerHeight;
      const margin = 10;
      Object.assign(host.style, {
        left: `${vx}px`,
        top: `${vy}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      const rect = target?.getBoundingClientRect();
      const left = rect ? Math.max(0, rect.left - vx) : 0;
      const right = rect ? Math.min(width, rect.right - vx) : 0;
      let top = rect ? Math.max(0, rect.top - vy) : 0;
      let bottom = rect ? Math.min(height, rect.bottom - vy) : 0;
      for (
        let parent = target?.parentElement;
        parent && parent !== document.body;
        parent = parent.parentElement
      ) {
        if (
          !["auto", "scroll", "hidden", "clip"].includes(
            getComputedStyle(parent).overflowY,
          )
        )
          continue;
        const clip = parent.getBoundingClientRect();
        top = Math.max(top, clip.top - vy);
        bottom = Math.min(bottom, clip.bottom - vy);
      }
      const hasHole = right > left && bottom > top;
      host.dataset.spotlight = String(hasHole);
      Object.assign(hole.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${Math.max(0, right - left)}px`,
        height: `${Math.max(0, bottom - top)}px`,
      });

      const panelWidth = dialog.offsetWidth;
      const panelHeight = Math.min(
        dialog.scrollHeight + 4,
        height - margin * 2,
      );
      let x = (width - panelWidth) / 2;
      let y = (height - panelHeight) / 2;
      let maxHeight = height - margin * 2;
      const overlaps =
        hasHole &&
        x < right + margin &&
        x + panelWidth > left - margin &&
        y < bottom + margin &&
        y + panelHeight > top - margin;
      if (overlaps) {
        if (width - right >= panelWidth + margin * 2) x = right + margin;
        else if (left >= panelWidth + margin * 2)
          x = left - panelWidth - margin;
        else {
          const above = top - margin * 2;
          const below = height - bottom - margin * 2;
          if (above >= below) {
            maxHeight = Math.max(48, above);
            y = Math.max(
              margin,
              top - margin - Math.min(panelHeight, maxHeight),
            );
          } else {
            maxHeight = Math.max(48, below);
            y = Math.min(
              bottom + margin,
              height - margin - Math.min(panelHeight, maxHeight),
            );
          }
        }
      }
      Object.assign(dialog.style, {
        left: `${x}px`,
        top: `${y}px`,
        maxHeight: `${maxHeight}px`,
      });
      if (!allowed(document.activeElement))
        dialog.focus({ preventScroll: true });
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(render);
    }
    function allowed(node: EventTarget | null) {
      return (
        node instanceof Node &&
        (dialog.contains(node) || !!target?.contains(node))
      );
    }
    function block(event: Event) {
      if (!allowed(event.target)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close.current();
      } else if (event.key === "Tab") {
        const controls = [
          ...(target?.matches(focusable) ? [target] : []),
          ...dialog.querySelectorAll<HTMLElement>(focusable),
          ...(target?.querySelectorAll<HTMLElement>(focusable) ?? []),
        ].filter((control) => control.getClientRects().length);
        if (!controls.length) return;
        const current = controls.indexOf(document.activeElement as HTMLElement);
        const next =
          current === -1
            ? event.shiftKey
              ? controls.length - 1
              : 0
            : (current + (event.shiftKey ? -1 : 1) + controls.length) %
              controls.length;
        event.preventDefault();
        controls[next].focus();
      } else block(event);
    }
    const observer = new MutationObserver(() => {
      needsIsolation = true;
      schedule();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "hidden",
        "open",
        "aria-expanded",
        "data-active-tool",
        "disabled",
      ],
    });
    const blocked = [
      "pointerdown",
      "click",
      "dblclick",
      "contextmenu",
      "wheel",
      "touchmove",
    ];
    for (const event of blocked)
      document.addEventListener(event, block, {
        capture: true,
        passive: false,
      });
    document.addEventListener("keydown", keyboard, true);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    render();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      size.disconnect();
      restore();
      target?.removeAttribute("data-guide-active");
      for (const event of blocked)
        document.removeEventListener(event, block, true);
      document.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      if (
        dialog.contains(document.activeElement) &&
        previousFocus instanceof HTMLElement
      )
        previousFocus.focus({ preventScroll: true });
    };
  }, [targets, hidden]);

  if (hidden) return null;
  return createPortal(
    <div className="guide-focus" ref={layer}>
      <div className="guide-spotlight" aria-hidden="true" ref={spotlight} />
      <section
        className="editor-guide"
        aria-label="Passo a passo do mural"
        tabIndex={-1}
        ref={panel}
      >
        <p className="guide-eyebrow">
          Siga o passo a passo para montar seu mural
        </p>
        <button
          type="button"
          className="icon-button guide-close"
          aria-label="Fechar passo a passo"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        {children}
      </section>
    </div>,
    document.body,
  );
}
