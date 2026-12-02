"""Kenya CBC defaults: subjects per grade and their short names. Pure data and a pure planning
function, so the same logic serves the admin buttons and the data migration."""
import re

EARLY = ["Language Activities", "Mathematical Activities", "Environmental Activities", "Creative Activities",
         "Religious Education Activities"]
LOWER = ["Environmental Activities", "Creative Activities", "Religious Education Activities", "English",
         "Kiswahili / Kenya Sign Language", "Mathematics", "Indigenous Language Activities"]
UPPER = ["English", "Kiswahili / Kenya Sign Language", "Mathematics", "Integrated Science", "Agriculture and Nutrition",
         "Social Studies", "Creative Arts", "Religious Education"]
JUNIOR = ["English", "Kiswahili / Kenya Sign Language", "Mathematics", "Integrated Science", "Agriculture and Nutrition",
          "Social Studies", "Religious Education", "Creative Arts and Sports", "Pre-Technical Studies"]

CBC_CURRICULUM = {
    "Playgroup": EARLY, "PP1": EARLY, "PP2": EARLY,
    "Grade 1": LOWER, "Grade 2": LOWER, "Grade 3": LOWER,
    "Grade 4": UPPER, "Grade 5": UPPER, "Grade 6": UPPER,
    "Grade 7": JUNIOR, "Grade 8": JUNIOR, "Grade 9": JUNIOR,
}
SHORT_NAMES = {
    "English": "ENG", "Mathematics": "MAT", "Kiswahili / Kenya Sign Language": "KIS", "Integrated Science": "INT-SCI",
    "Agriculture and Nutrition": "AGR", "Social Studies": "SST", "Religious Education": "RE", "Creative Arts": "C-ARTS",
    "Creative Arts and Sports": "CAS", "Pre-Technical Studies": "PTS", "Environmental Activities": "ENV-ACT",
    "Language Activities": "LANG-ACT", "Mathematical Activities": "MATH-ACT", "Creative Activities": "CRE-ACT",
    "Religious Education Activities": "RE-ACT", "Indigenous Language Activities": "IND-LANG",
}
# Other spellings schools commonly use, so existing subjects are reused instead of duplicated.
ALIASES = {
    "Mathematics": ["maths", "math"], "Kiswahili / Kenya Sign Language": ["kiswahili"],
    "Agriculture and Nutrition": ["agriculture"], "Pre-Technical Studies": ["pretechnical"],
}


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def plan_subjects(grades, subjects, mapped):
    """grades: [(id, name)]; subjects: [(id, name, code)]; mapped: {(grade_id, subject_id)}.
    Returns (to_create, to_map): to_create = [(name, code, [grade_ids])]; to_map = [(subject_id, grade_id)].
    Only adds what is missing: nothing is renamed, removed or re-coded."""
    by_grade = {norm(n): i for i, n in grades}
    by_name = {}
    for sid, name, _ in subjects:
        by_name.setdefault(norm(name), sid)
    codes = {c for _, _, c in subjects}
    wanted = {}
    for gname, subs in CBC_CURRICULUM.items():
        gid = by_grade.get(norm(gname))
        if gid:
            for s in subs:
                wanted.setdefault(s, []).append(gid)
    to_create, to_map = [], []
    for name, gids in wanted.items():
        sid = by_name.get(norm(name)) or next((by_name[a] for a in ALIASES.get(name, []) if a in by_name), None)
        if sid is None:
            base = SHORT_NAMES.get(name) or re.sub(r"[^A-Z]", "", name.upper())[:6] or "SUBJ"
            code, n = base, 2
            while code in codes:
                code, n = f"{base}{n}", n + 1
            codes.add(code)
            to_create.append((name, code, list(gids)))
        else:
            to_map.extend((sid, g) for g in gids if (g, sid) not in mapped)
    return to_create, to_map
