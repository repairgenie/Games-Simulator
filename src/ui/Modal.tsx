import type { ReactNode } from "react";

interface Props {
  title: string;
  icon?: string;
  onClose: () => void;
  closeLabel?: string;
  wide?: boolean;
  children: ReactNode;
}

export function Modal({ title, icon, onClose, closeLabel = "Close", wide, children }: Props) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`panel ${wide ? "panel-wide" : ""}`}>
        <div className="panel-head">
          <h2>
            {icon && <span className="panel-icon">{icon}</span>}
            {title}
          </h2>
          <button className="btn" onClick={onClose}>
            {closeLabel}
          </button>
        </div>
        <div className="panel-body">{children}</div>
      </div>
    </div>
  );
}
