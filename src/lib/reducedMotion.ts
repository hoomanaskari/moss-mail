/** Whether the system asks apps to keep movement to a minimum. */
export const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
