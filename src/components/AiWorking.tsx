import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useAiBusy } from "../data/dreamAi";

/** Shows that the AI is preparing an answer, and that it may take a while. */
export function AiWorking() {
  return useAiBusy() ? <Notice /> : null;
}

// Mounted only while a request runs, so the "slow" state starts fresh.
function Notice() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 12_000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <p className="notice ai-working" role="status">
      <LoaderCircle size={18} className="spin" aria-hidden="true" />
      {slow
        ? "Ainda preparando. Às vezes a IA fica sobrecarregada e demora mais. Pode levar até um minuto."
        : "A IA está preparando a sugestão. Isso leva alguns segundos."}
    </p>
  );
}
