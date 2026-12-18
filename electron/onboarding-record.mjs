export const WELCOME_VERSION = 1;
export const ONBOARDING_CLOUD_HINT = "onboarding-cloud-v1";

export function onboardingHints(config) {
  const record = config && typeof config === "object" && config.onboarding && typeof config.onboarding === "object" ? config.onboarding : {};
  return Array.isArray(record.hintsSeen) ? record.hintsSeen.filter(hint => typeof hint === "string") : [];
}

/** Kept in the config of an office made from the rail's "+": the setup wizard is still to run there, whatever another office
 * on the same address finished (the browser's own "welcome done" mark is shared by every office of this computer). */
export const NEW_OFFICE_HINT = "new-office-v1";
