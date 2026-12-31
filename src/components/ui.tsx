import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, LoaderCircle } from "lucide-react";
import type { Store } from "../data/useWorkspace";
import { useAction } from "../data/useAction";
import type { Workspace } from "../data/model";
export type ScreenProps = { store: Store & { data: Workspace } };
export function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  return (
    <>
      {action.error && (
        <p className="notice error" role="alert">
          {action.error}
        </p>
      )}
      {action.message && (
        <p className="notice success" role="status">
          {action.message}
        </p>
      )}
    </>
  );
}
export function Modal({
  title,
  onClose,
  children,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  // On the page itself, so a dialog opened from inside a closed part (such as
  // a list that folds) never stays open out of sight, blocking every tap.
  return createPortal(
    <dialog
      ref={ref}
      onCancel={onClose}
      aria-label={title}
      className={className}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Fechar janela"
        >
          <X size={24} />
        </button>
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
/** A cut-out from the app's own stickers, only to decorate. */
export function Sticker({
  name,
  className = "sticker",
}: {
  name: string;
  className?: string;
}) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}brand/stickers/${name}.webp`}
      alt=""
      draggable={false}
      className={className}
    />
  );
}
/** An empty screen: one sticker, one sentence and the next step. */
export function Empty({
  title,
  sticker = "flor-de-haste",
  children,
}: {
  title: string;
  sticker?: string;
  children: ReactNode;
}) {
  return (
    <div className="empty-state">
      <Sticker name={sticker} />
      <h2>{title}</h2>
      <div>{children}</div>
    </div>
  );
}
export function Submit({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <button type="submit" disabled={pending}>
      {pending && <LoaderCircle size={20} className="spin" />}
      {pending ? "Salvando…" : children}
    </button>
  );
}
/** The name of the area on a white label, over the paper of the area. */
export function PageTitle({
  title,
  phrase,
  children,
}: {
  title: string;
  /** A sentence instead of the name of the area: plain letters, easy to read. */
  phrase?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div className="page-band">
        <h1 tabIndex={-1} className={phrase ? "is-phrase" : undefined}>
          {title}
        </h1>
      </div>
      {children && <p className="page-subtitle">{children}</p>}
    </div>
  );
}
