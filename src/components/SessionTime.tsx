/** The time of a session, for its reminder. */
export function SessionTime({
  value,
  onChange,
}: {
  value: string;
  onChange: (time: string) => void;
}) {
  return (
    <label>
      Horário <span className="muted">(opcional)</span>
      <input
        type="time"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="small muted">
        Com horário e os lembretes ligados, o app avisa 15 minutos antes.
      </span>
    </label>
  );
}
