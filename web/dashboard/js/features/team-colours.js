/* ---------- Team colours: each side's own colour, tuned to read on the dark background ---------- */
const TEAM_COL = {
  India: "#E8A93A",
  Australia: "#C9A978",
  England: "#9B86E0",
  "New Zealand": "#9A8CA6",
  Pakistan: "#7E9BE8",
  "South Africa": "#C9A978",
  "Sri Lanka": "#7E9BE8",
  "West Indies": "#D9895B",
  Bangladesh: "#9B86E0",
  Afghanistan: "#E86CA0",
  Zimbabwe: "#4FA3C7",
  Ireland: "#E8A93A",
  Netherlands: "#4FA3C7",
  Scotland: "#E86CA0",
  Nepal: "#D9895B",
  "United Arab Emirates": "#9A8CA6",
  Oman: "#9B86E0",
  Namibia: "#7E9BE8",
  "United States of America": "#E86CA0",
  Canada: "#9B86E0",
  Uganda: "#C9A978",
  "Papua New Guinea": "#D9895B",
  "Hong Kong": "#D9895B",
  Kenya: "#E8A93A",
  // IPL
  "Chennai Super Kings": "#C9A978",
  "Mumbai Indians": "#E86CA0",
  "Royal Challengers Bengaluru": "#9B86E0",
  "Royal Challengers Bangalore": "#9B86E0",
  "Kolkata Knight Riders": "#E86CA0",
  "Sunrisers Hyderabad": "#4FA3C7",
  "Delhi Capitals": "#E86CA0",
  "Delhi Daredevils": "#E86CA0",
  "Punjab Kings": "#D9895B",
  "Kings XI Punjab": "#D9895B",
  "Rajasthan Royals": "#D9895B",
  "Gujarat Titans": "#9A8CA6",
  "Lucknow Super Giants": "#7E9BE8",
  "Deccan Chargers": "#9A8CA6",
  "Rising Pune Supergiant": "#E86CA0",
  "Rising Pune Supergiants": "#E86CA0",
  "Gujarat Lions": "#4FA3C7",
  "Pune Warriors": "#E86CA0",
  "Kochi Tuskers Kerala": "#4FA3C7",
  // BBL / WBBL
  "Perth Scorchers": "#4FA3C7",
  "Sydney Sixers": "#D9895B",
  "Sydney Thunder": "#E8A93A",
  "Melbourne Stars": "#E8A93A",
  "Melbourne Renegades": "#9B86E0",
  "Brisbane Heat": "#7E9BE8",
  "Adelaide Strikers": "#E86CA0",
  "Hobart Hurricanes": "#E86CA0",
  // PSL
  "Lahore Qalandars": "#E8A93A",
  "Karachi Kings": "#E86CA0",
  "Islamabad United": "#D9895B",
  "Peshawar Zalmi": "#C9A978",
  "Quetta Gladiators": "#E86CA0",
  "Multan Sultans": "#7E9BE8",
  // CPL
  "Trinbago Knight Riders": "#E86CA0",
  "Guyana Amazon Warriors": "#E8A93A",
  "Jamaica Tallawahs": "#C9A978",
  "Barbados Royals": "#D9895B",
  "Saint Lucia Kings": "#E86CA0",
  "St Kitts and Nevis Patriots": "#D9895B",
  // SA20
  "Durban's Super Giants": "#7E9BE8",
  "Joburg Super Kings": "#C9A978",
  "MI Cape Town": "#E86CA0",
  "Paarl Royals": "#D9895B",
  "Pretoria Capitals": "#E86CA0",
  "Sunrisers Eastern Cape": "#4FA3C7",
  // ILT20
  "Abu Dhabi Knight Riders": "#E86CA0",
  "Desert Vipers": "#9B86E0",
  "Dubai Capitals": "#E86CA0",
  "Gulf Giants": "#4FA3C7",
  "MI Emirates": "#E86CA0",
  "Sharjah Warriors": "#E8A93A",
  "Sharjah Warriorz": "#E8A93A",
  // Major League Cricket
  "Los Angeles Knight Riders": "#E86CA0",
  "MI New York": "#E86CA0",
  "San Francisco Unicorns": "#4FA3C7",
  "Seattle Orcas": "#7E9BE8",
  "Texas Super Kings": "#C9A978",
  "Washington Freedom": "#9B86E0",
  // The Hundred (men's and women's sides share names)
  "Birmingham Phoenix": "#4FA3C7",
  "London Spirit": "#E86CA0",
  "Manchester Originals": "#E86CA0",
  "Northern Superchargers": "#C9A978",
  "Oval Invincibles": "#7E9BE8",
  "Southern Brave": "#E8A93A",
  "Trent Rockets": "#9B86E0",
  "Welsh Fire": "#D9895B",
  // WPL (Delhi Capitals, Mumbai Indians and RCB are shared with the IPL above)
  "Gujarat Giants": "#4FA3C7",
  "UP Warriorz": "#E86CA0",
  // Vitality Blast / County Championship
  "Birmingham Bears": "#E86CA0",
  Derbyshire: "#E86CA0",
  Durham: "#7E9BE8",
  Essex: "#9B86E0",
  Glamorgan: "#C9A978",
  Gloucestershire: "#9B86E0",
  Hampshire: "#E86CA0",
  Kent: "#7E9BE8",
  Lancashire: "#D9895B",
  Leicestershire: "#E8A93A",
  Middlesex: "#D9895B",
  Northamptonshire: "#E86CA0",
  Nottinghamshire: "#E8A93A",
  Somerset: "#D9895B",
  Surrey: "#9A8CA6",
  Sussex: "#E86CA0",
  Warwickshire: "#E86CA0",
  Worcestershire: "#E8A93A",
  Yorkshire: "#C9A978",
  // Super Smash / Plunket Shield
  Auckland: "#E86CA0",
  Canterbury: "#9B86E0",
  "Central Districts": "#E8A93A",
  "Northern Districts": "#C9A978",
  Otago: "#4FA3C7",
  Wellington: "#E86CA0",
  // BPL
  "Chattogram Challengers": "#4FA3C7",
  "Chattogram Royals": "#4FA3C7",
  "Comilla Victorians": "#9B86E0",
  "Dhaka Capitals": "#E86CA0",
  "Dhaka Dominators": "#E86CA0",
  "Durdanto Dhaka": "#E86CA0",
  "Fortune Barishal": "#E86CA0",
  "Khulna Tigers": "#C9A978",
  "Rangpur Riders": "#E8A93A",
  "Sylhet Strikers": "#7E9BE8",
  "Durbar Rajshahi": "#D9895B",
  "Rajshahi Warriors": "#D9895B",
  // LPL
  "Colombo Strikers": "#E86CA0",
  "Dambulla Aura": "#C9A978",
  "Dambulla Sixers": "#C9A978",
  "Galle Gladiators": "#E8A93A",
  "Galle Marvels": "#E8A93A",
  "Galle Titans": "#E8A93A",
  "Jaffna Kings": "#E86CA0",
  "Kandy Falcons": "#9B86E0",
  "B-Love Kandy": "#9B86E0",
};
function teamColor(name) {
  if (!name) return null;
  const n = String(name)
    .replace(/ (Women|Men|A|U19|Under-19s?)$/i, "")
    .trim();
  return TEAM_COL[n] || null;
}
const _hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const _colDist = (a, b) => {
  const x = _hexRgb(a),
    y = _hexRgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
/* Colours for the two sides of a match: their own when they differ enough, the usual pair otherwise. */
function matchColors(t1, t2) {
  let a = teamColor(t1) || "#E8A93A",
    b = teamColor(t2) || "#E86CA0";
  if (_colDist(a, b) < 90) b = _colDist(a, "#E86CA0") > 90 ? "#E86CA0" : "#E8A93A";
  return [a, b];
}
/* Player-card header: the profile's top block takes the player's team colour. */
function teamCard(w, rec) {
  const ph = w && w.querySelector(".phead");
  if (!ph || ph.classList.contains("pcard")) return;
  const col = teamColor(rec && rec.team);
  ph.classList.add("pcard");
  ph.style.setProperty("--tc", col || "#E8A93A");
  if (rec && rec.team) {
    const sub = ph.querySelector(".dim");
    if (sub)
      sub.insertAdjacentHTML("afterbegin", `<span class="tchip"><i></i>${esc(rec.team)}</span>`);
  }
}
