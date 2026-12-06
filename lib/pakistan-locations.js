// Pure, client-and-server-safe Pakistan Province -> Cities directory & strict cross-check engine.
// Covers all 7 provinces/territories, district headquarters, major cities, cantonments & key tehsils.

import { PROVINCES } from "./store.js";

export const PAKISTAN_CITIES_BY_PROVINCE = {
  Punjab: [
    "Lahore",
    "Rawalpindi",
    "Faisalabad",
    "Multan",
    "Gujranwala",
    "Sialkot",
    "Bahawalpur",
    "Sargodha",
    "Sheikhupura",
    "Rahim Yar Khan",
    "Jhang",
    "Dera Ghazi Khan",
    "Gujrat",
    "Sahiwal",
    "Wah Cantt",
    "Kasur",
    "Okara",
    "Chiniot",
    "Kamoke",
    "Hafizabad",
    "Sadiqabad",
    "Burewala",
    "Khanewal",
    "Muzaffargarh",
    "Mandi Bahauddin",
    "Jhelum",
    "Khanpur",
    "Pakpattan",
    "Daska",
    "Gojra",
    "Muridke",
    "Bahawalnagar",
    "Samundri",
    "Jaranwala",
    "Chishtian",
    "Attock",
    "Vehari",
    "Kot Addu",
    "Ferozewala",
    "Chakwal",
    "Gujar Khan",
    "Kamalia",
    "Ahmedpur East",
    "Kot Radha Kishan",
    "Wazirabad",
    "Layyah",
    "Taxila",
    "Khushab",
    "Mianwali",
    "Lodhran",
    "Hasilpur",
    "Arifwala",
    "Sambrial",
    "Jatoi",
    "Haroonabad",
    "Narowal",
    "Bhalwal",
    "Toba Tek Singh",
    "Bhakkar",
    "Chichawatni",
    "Pattoki",
    "Shakargarh",
    "Nankana Sahib",
    "Rajanpur",
    "Murree",
    "Hassan Abdal",
    "Talagang",
    "Kharian",
    "Lalamusa",
    "Sarai Alamgir",
    "Pind Dadan Khan",
    "Dipalpur",
    "Renala Khurd",
    "Mailsi",
    "Taunsa",
    "Shorkot",
    "Mian Channu",
    "Kabirwala",
    "Fort Abbas",
    "Dunyapur",
    "Shahkot",
    "Sangla Hill",
    "Sillanwali",
    "Jauharabad",
    "Kallur Kot",
    "Fateh Jang",
    "Pindi Gheb",
    "Sohawa",
    "Dina",
    "Kahuta",
    "Kallar Syedan",
    "Pasrur",
    "Zafarwal",
    "Jalalpur Jattan",
    "Phalia",
    "Malakwal",
    "Chunian",
    "Raiwind",
    "Kot Momin",
    "Kamra",
  ],
  Sindh: [
    "Karachi",
    "Hyderabad",
    "Sukkur",
    "Larkana",
    "Nawabshah",
    "Mirpur Khas",
    "Jacobabad",
    "Shikarpur",
    "Khairpur",
    "Dadu",
    "Tando Allahyar",
    "Tando Adam",
    "Umerkot",
    "Badin",
    "Thatta",
    "Kotri",
    "Jamshoro",
    "Ghotki",
    "Kandhkot",
    "Kashmore",
    "Shahdadkot",
    "Kamber",
    "Moro",
    "Naushahro Feroze",
    "Sanghar",
    "Shahdadpur",
    "Tando Muhammad Khan",
    "Matiari",
    "Hala",
    "Sujawal",
    "Mithi",
    "Tharparkar",
    "Daharki",
    "Mirpur Mathelo",
    "Pano Aqil",
    "Rohri",
    "Ranipur",
    "Sehwan",
    "Mehar",
    "Ratodero",
    "Sakrand",
    "Khipro",
    "Digri",
    "Kunri",
    "Matli",
    "Nooriabad",
  ],
  "Khyber Pakhtunkhwa": [
    "Peshawar",
    "Mardan",
    "Mingora",
    "Swat",
    "Kohat",
    "Abbottabad",
    "Dera Ismail Khan",
    "Nowshera",
    "Charsadda",
    "Swabi",
    "Mansehra",
    "Haripur",
    "Bakka Purana",
    "Hattar",
    "Havelian",
    "Bannu",
    "Karak",
    "Lakki Marwat",
    "Tank",
    "Chitral",
    "Timergara",
    "Lower Dir",
    "Upper Dir",
    "Dir",
    "Batkhela",
    "Malakand",
    "Buner",
    "Daggar",
    "Shangla",
    "Alpuri",
    "Battagram",
    "Besham",
    "Balakot",
    "Naran",
    "Oghi",
    "Risalpur",
    "Pabbi",
    "Jehangira",
    "Topi",
    "Takht Bhai",
    "Shabqadar",
    "Tangi",
    "Hangu",
    "Parachinar",
    "Kurram",
    "Landi Kotal",
    "Jamrud",
    "Khyber",
    "Miran Shah",
    "Wana",
    "Bara",
    "Ghazi",
    "Khalabat",
    "Khanpur Dam",
  ],
  Balochistan: [
    "Quetta",
    "Turbat",
    "Khuzdar",
    "Hub",
    "Chaman",
    "Gwadar",
    "Dera Murad Jamali",
    "Dera Allah Yar",
    "Usta Muhammad",
    "Sibi",
    "Zhob",
    "Loralai",
    "Pishin",
    "Kalat",
    "Mastung",
    "Nushki",
    "Panjgur",
    "Pasni",
    "Ormara",
    "Jiwani",
    "Kharan",
    "Dalbandin",
    "Chagai",
    "Lasbela",
    "Uthal",
    "Bela",
    "Winder",
    "Gaddani",
    "Ziarat",
    "Qila Saifullah",
    "Qila Abdullah",
    "Muslim Bagh",
    "Barkhan",
    "Kohlu",
    "Dera Bugti",
    "Sui",
    "Mach",
    "Dhadar",
    "Bhag",
    "Gandawah",
    "Jhal Magsi",
    "Awaran",
    "Washuk",
    "Surab",
  ],
  "Islamabad Capital Territory": [
    "Islamabad",
    "Bhara Kahu",
    "Tarnol",
    "Bani Gala",
    "Chak Shahzad",
    "Rawat",
    "Sihala",
    "Koral",
    "Golra",
    "Shah Allah Ditta",
    "Nilore",
    "Lehtrar",
  ],
  "Gilgit-Baltistan": [
    "Gilgit",
    "Skardu",
    "Chilas",
    "Hunza",
    "Karimabad",
    "Aliabad",
    "Gahkuch",
    "Ghizer",
    "Astore",
    "Khaplu",
    "Ghanche",
    "Shigar",
    "Kharmang",
    "Nagar",
    "Sost",
    "Juglot",
    "Danyor",
    "Diamer",
  ],
  "Azad Jammu & Kashmir": [
    "Muzaffarabad",
    "Mirpur",
    "Rawalakot",
    "Kotli",
    "Bhimber",
    "Bagh",
    "Pallandri",
    "Sudhnoti",
    "Hattian Bala",
    "Athmuqam",
    "Neelum",
    "Haveli",
    "Forward Kahuta",
    "Dadyal",
    "Chakswari",
    "Islamgarh",
    "Barnala",
    "Samahni",
    "Sehnsa",
    "Hajira",
    "Abbaspur",
    "Garhi Dupatta",
    "Chikar",
  ],
};

// Common Pakistani city abbreviations & alternate spellings -> canonical city name
const CITY_ALIASES = {
  lhr: "Lahore",
  khi: "Karachi",
  isb: "Islamabad",
  rwp: "Rawalpindi",
  pindi: "Rawalpindi",
  fsd: "Faisalabad",
  pew: "Peshawar",
  mux: "Multan",
  qta: "Quetta",
  skt: "Sialkot",
  guj: "Gujranwala",
  hyd: "Hyderabad",
  "dg khan": "Dera Ghazi Khan",
  "d g khan": "Dera Ghazi Khan",
  "di khan": "Dera Ismail Khan",
  "d i khan": "Dera Ismail Khan",
  ryk: "Rahim Yar Khan",
  "r y khan": "Rahim Yar Khan",
  "rahimyar khan": "Rahim Yar Khan",
  "shaheed benazirabad": "Nawabshah",
  benazirabad: "Nawabshah",
  wah: "Wah Cantt",
  "wah cantonment": "Wah Cantt",
  tts: "Toba Tek Singh",
  mzd: "Muzaffarabad",
  "mirpur azad kashmir": "Mirpur",
  "mirpur ajk": "Mirpur",
  "mirpurkhas": "Mirpur Khas",
  "tando allah yar": "Tando Allahyar",
  "qambar": "Kamber",
  "qambar shahdadkot": "Shahdadkot",
  "mandi baha ud din": "Mandi Bahauddin",
  "d i k": "Dera Ismail Khan",
  "abbotabad": "Abbottabad",
  "abottabad": "Abbottabad",
  "peshaware": "Peshawar",
  "haripure": "Haripur",
  "bakkapurana": "Bakka Purana",
  "bakkah purana": "Bakka Purana",
  "rawalpind": "Rawalpindi",
  "faislabad": "Faisalabad",
  "gujrawala": "Gujranwala",
  "bahawalpure": "Bahawalpur",
  "sargoda": "Sargodha",
  "sheikhpura": "Sheikhupura",
  "manshera": "Mansehra",
  "chaksawari": "Chakswari",
  "rawlakot": "Rawalakot",
  "khalabat township": "Khalabat",
};

function normalizeKey(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[.,/\\_-]+/g, " ")
    .replace(/\s+/g, " ");
}

// Build fast lookup maps once at module load
const CITY_TO_PROVINCE = new Map();
const CANONICAL_BY_KEY = new Map();

for (const province of PROVINCES) {
  const list = PAKISTAN_CITIES_BY_PROVINCE[province] || [];
  for (const city of list) {
    const key = normalizeKey(city);
    if (!CITY_TO_PROVINCE.has(key)) {
      CITY_TO_PROVINCE.set(key, province);
      CANONICAL_BY_KEY.set(key, city);
    }
  }
}

for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
  const key = normalizeKey(alias);
  const canonKey = normalizeKey(canonical);
  const prov = CITY_TO_PROVINCE.get(canonKey);
  if (prov) {
    CITY_TO_PROVINCE.set(key, prov);
    CANONICAL_BY_KEY.set(key, CANONICAL_BY_KEY.get(canonKey) || canonical);
  }
}

/** Returns sorted list of cities for a given Pakistani province/territory. */
export function getCitiesForProvince(province) {
  const list = PAKISTAN_CITIES_BY_PROVINCE[String(province || "").trim()];
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => a.localeCompare(b));
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const next = Math.min(prev[j] + 1, cur + 1, prev[j - 1] + cost);
      prev[j - 1] = cur;
      cur = next;
    }
    prev[b.length] = cur;
  }
  return prev[b.length];
}

/** Finds closest city suggestion inside the chosen province for minor typos (edit distance <= 2). */
export function suggestCityInProvince(rawCity, province) {
  const key = normalizeKey(rawCity);
  if (!key || key.length < 3) return null;
  const list = PAKISTAN_CITIES_BY_PROVINCE[String(province || "").trim()] || [];
  let best = null;
  let bestDist = 3;
  for (const city of list) {
    const ck = normalizeKey(city);
    if (ck.startsWith(key)) return city;
    const d = levenshtein(key, ck);
    if (d < bestDist) {
      bestDist = d;
      best = city;
    }
  }
  return best;
}

/**
 * Strictly cross-checks whether `city` belongs to `province`.
 * Returns:
 *  - `{ ok: true, city: canonicalCity, province }` if verified
 *  - `{ ok: false, mismatch: true, expectedProvince, suggestedCity, error }` if city belongs to a DIFFERENT province
 *  - `{ ok: false, mismatch: false, suggestedCity, error }` if city is missing or not found in that province
 */
export function validateCityInProvince(rawCity, rawProvince) {
  const province = String(rawProvince || "").trim();
  const cityText = String(rawCity || "").trim();

  if (!province || !PROVINCES.includes(province)) {
    return {
      ok: false,
      mismatch: false,
      error: "Please select your province first.",
    };
  }

  if (cityText.length < 2) {
    return {
      ok: false,
      mismatch: false,
      error: `Please select or enter a valid city in ${province}.`,
    };
  }

  const key = normalizeKey(cityText);
  const matchedProvince = CITY_TO_PROVINCE.get(key);
  const canonicalCity = CANONICAL_BY_KEY.get(key);

  if (matchedProvince && canonicalCity) {
    if (matchedProvince === province) {
      return { ok: true, city: canonicalCity, province };
    }
    return {
      ok: false,
      mismatch: true,
      expectedProvince: matchedProvince,
      suggestedCity: canonicalCity,
      error: `“${canonicalCity}” is in ${matchedProvince}, not ${province}. Please select ${matchedProvince} or choose a city in ${province}.`,
    };
  }

  // Handle "City, Province" or "Area, City" formats gracefully if the known city name is part of it
  const parts = cityText.split(",").map((s) => normalizeKey(s)).filter(Boolean);
  for (const part of parts) {
    const partProv = CITY_TO_PROVINCE.get(part);
    const partCity = CANONICAL_BY_KEY.get(part);
    if (partProv && partCity) {
      if (partProv === province) {
        return { ok: true, city: partCity, province };
      }
      return {
        ok: false,
        mismatch: true,
        expectedProvince: partProv,
        suggestedCity: partCity,
        error: `“${partCity}” is in ${partProv}, not ${province}. Please select ${partProv} or choose a city in ${province}.`,
      };
    }
  }

  const suggestion = suggestCityInProvince(cityText, province);
  return {
    ok: false,
    mismatch: false,
    suggestedCity: suggestion,
    error: suggestion
      ? `“${cityText}” was not found in ${province}. Did you mean ${suggestion}?`
      : `“${cityText}” is not a recognized city in ${province}. Please pick a city from the ${province} list.`,
  };
}
