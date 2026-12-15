const { englishText } = require("./native-text.cjs");

const hasSettings = (place) => Boolean(place.profile || place.renames || place.paint || place.together !== undefined || place.makeHome || place.removable);

const placeName = (place, t) => (place.kind !== "computer" ? place.name : place.profile && place.named && place.name ? place.name : t("rail.thisComputer"));

/** The Server menu's "Open settings for {place}" and "Add a place for your bots", each opened by the rail's own page (`open(sheet)`).
 * `place`: the place on screen as the rail lists it. Nothing while the rail isn't shown (`railShown`). */
function placeMenuRows({ railShown, place, open, t = englishText.t }) {
  if (!railShown) return [];
  return [
    ...(place && hasSettings(place) ? [{ id: "workspace-place-settings", label: t("room.panel.openAria", { name: placeName(place, t) }), click: () => open("place-settings") }] : []),
    { id: "workspace-add-place", label: t("rail.addAny"), click: () => open("add-place") },
  ];
}

module.exports = { placeMenuRows };
