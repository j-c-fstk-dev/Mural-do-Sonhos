// The three free days, asked for on the sales page after trying a dream. The
// link opens the app with ?teste=<code of the ready path>, which stays in the
// address until the trial starts: it goes along when the person leaves the
// Instagram browser for their own.
const PARAM = "teste";

export const trialLink = (path: string) => `/?${PARAM}=${path}`;

export function askedTrial() {
  return new URLSearchParams(location.search).get(PARAM);
}

export function forgetTrialLink() {
  if (askedTrial() === null) return;
  const url = new URL(location.href);
  url.searchParams.delete(PARAM);
  history.replaceState(history.state, "", url);
}

/** Inside Instagram and the like, what is created does not follow the person. */
export const insideAnotherApp = /Instagram|FBA[NV]|musical_ly|TikTok/i.test(
  navigator.userAgent,
);
