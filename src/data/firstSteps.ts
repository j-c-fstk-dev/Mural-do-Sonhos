const HIDE_KEY = "mural:first-steps-hidden";

/** The person hid the list of first steps on the home. */
export function firstStepsHidden() {
  return localStorage.getItem(HIDE_KEY) === "1";
}

export function hideFirstSteps() {
  localStorage.setItem(HIDE_KEY, "1");
}
