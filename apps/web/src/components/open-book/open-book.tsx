import "./open-book.css";

const LEAVES = [5, 4, 3, 2, 1] as const;

function PageStack({ side }: { side: "left" | "right" }) {
  return (
    <div className={`ob-stack ob-stack-${side}`}>
      {LEAVES.map((n) => (
        <span
          key={n}
          className="ob-leaf ob-leaf-edge"
          style={{ "--n": n } as React.CSSProperties}
        />
      ))}
      <span className="ob-leaf ob-leaf-top" />
    </div>
  );
}

/**
 * The drawn hardcover behind a page of real content: cloth boards, page stack, curved paper and a
 * ribbon in the fold (D116). Decoration only. The parent needs the `open-book` class; it shows one
 * page with the left one running off the screen, or both pages with `ob-spread-sm`/`ob-spread-md`.
 */
export function BookStage({
  className = "",
  ribbonClassName = "",
}: {
  className?: string;
  ribbonClassName?: string;
}) {
  return (
    <div aria-hidden="true" className={`ob-stage ${className}`}>
      <div className="ob-board" />
      <PageStack side="left" />
      <PageStack side="right" />
      <div className={`ob-ribbon ${ribbonClassName}`}>
        <span className="lm-ribbon-pull" />
      </div>
    </div>
  );
}
