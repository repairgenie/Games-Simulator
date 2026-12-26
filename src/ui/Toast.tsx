import { useEffect } from "react";
import { useGame } from "../state/store";

export function ToastView() {
  const toast = useGame((s) => s.toast);
  const clearToast = useGame((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const id = toast.id;
    const t = window.setTimeout(() => clearToast(id), 2600);
    return () => window.clearTimeout(t);
  }, [toast, clearToast]);

  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.kind}`} key={toast.id}>
      {toast.text}
    </div>
  );
}
