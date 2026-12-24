"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function LegalToc({
  sections,
}: {
  sections: ReadonlyArray<{ id: string; title: string }>;
}) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? "");

  useEffect(() => {
    if (sections.length === 0) {
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = sections[0].id;
      for (const section of sections) {
        const el = document.getElementById(section.id);
        if (el && el.getBoundingClientRect().top <= 140) {
          current = section.id;
        }
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [sections]);

  return (
    <ul className="legal-rail-list">
      {sections.map((section) => {
        const active = section.id === activeId;
        return (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={active ? "location" : undefined}
              onClick={() => setActiveId(section.id)}
              className={cn(
                "legal-rail-link focus-visible:rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                active && "legal-rail-link-active",
              )}
            >
              {section.title}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
