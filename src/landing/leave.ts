// The link at the end of each e-mail. It waits for a tap, because mail
// programs open links on their own to check them.
const button = document.querySelector<HTMLButtonElement>("[data-leave]")!;
const answer = document.querySelector<HTMLElement>("[data-answer]")!;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

button.addEventListener("click", async () => {
  button.disabled = true;
  answer.textContent = "";
  try {
    const result = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/mural_leave_news`,
      {
        method: "POST",
        headers: { apikey: key, "content-type": "application/json" },
        body: JSON.stringify({
          p_token: new URLSearchParams(location.search).get("c"),
        }),
        credentials: "omit",
      },
    );
    if (!result.ok || !location.search.includes("c=")) throw new Error();
    button.hidden = true;
    answer.textContent = "Pronto! Você não vai mais receber esses e-mails.";
  } catch {
    button.disabled = false;
    answer.textContent =
      "Não deu certo. Confira se abriu o link completo do e-mail ou escreva para natejorgek@gmail.com.";
  }
});
