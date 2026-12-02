// Suggested short names for Kenya CBC subjects. Used to pre-fill the form; the admin can change any of them.
export const SHORT_DEFAULTS = {
  "english": "ENG", "mathematics": "MAT", "kiswahili / kenya sign language": "KIS", "integrated science": "INT-SCI",
  "agriculture and nutrition": "AGR", "social studies": "SST", "religious education": "RE", "creative arts": "C-ARTS",
  "creative arts and sports": "CAS", "pre-technical studies": "PTS", "environmental activities": "ENV-ACT",
  "language activities": "LANG-ACT", "mathematical activities": "MATH-ACT", "creative activities": "CRE-ACT",
  "religious education activities": "RE-ACT", "indigenous language activities": "IND-LANG",
};
export const defaultShort = (name) => SHORT_DEFAULTS[(name || "").trim().toLowerCase()] || "";
