import { useState } from "react";
import { Modal, Btn, Input, ErrorNote } from "./ui";

/** A small form for editing one listed item. Stays open and shows the reason if the server says no. */
export default function EditModal({ title, fields, initial, onSave, onClose }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true); setError("");
    try { await onSave(v); onClose(); } catch (x) { setError(x.message); setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn loading={busy} onClick={submit}>Save changes</Btn></>}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        {fields.map((f) => (
          <Input key={f.key} label={f.label} type={f.type || "text"} step={f.step} required={f.required !== false} hint={f.hint}
            value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
        ))}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
