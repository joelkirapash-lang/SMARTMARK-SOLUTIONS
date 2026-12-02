import io

from openpyxl import load_workbook

from app.cbc import CBC_CURRICULUM, SHORT_NAMES
from tests.conftest import setup_school, create_account, make_school


def _names(api, tok, path):
    return sorted(x["name"] for x in api.get(path, tok).get_json())


def _staff(api, s, first, **acct):
    j, pw, tok = create_account(api, s["admin"], role="TEACHER", first_name=first, second_name="Tee", **acct)
    api.post("/api/auth/change-password", tok, json={"current_password": pw, "new_password": "TeachPass1"})
    return j["user"]["id"], api.login(j["credentials"]["email"], "TeachPass1")


def _kid(api, s, first, adm, stream):
    j, _, _ = create_account(api, s["admin"], role="STUDENT", first_name=first, second_name="Kid", admission_number=adm,
                             grade_id=s["grade"]["id"], stream_id=stream)
    return j["user"]["id"]


def _save(api, tok, s, exam, subject, stream, rows):
    return api.post("/api/marks/grid", tok, json={"exam_id": exam["id"], "grade_id": s["grade"]["id"], "stream_id": stream,
                                                   "subject_id": subject["id"], "rows": rows})


def test_every_grade_gets_a_main_class_and_existing_classes_are_left_alone(api, super_token):
    s = setup_school(api, super_token)                        # Grade 4 already has stream "A" added by hand
    g4 = s["grade"]["id"]
    assert _names(api, s["admin"], f"/api/streams?grade_id={g4}") == ["A", "Main"]
    g9 = api.post("/api/grades", s["admin"], json={"name": "Grade 9", "order_index": 9}).get_json()["id"]
    assert _names(api, s["admin"], f"/api/streams?grade_id={g9}") == ["Main"]          # new grades start with a working class
    main9 = api.get(f"/api/streams?grade_id={g9}", s["admin"]).get_json()[0]["id"]
    main4 = next(x["id"] for x in api.get(f"/api/streams?grade_id={g4}", s["admin"]).get_json() if x["name"] == "Main")
    api.delete(f"/api/streams/{main9}", s["admin"]); api.delete(f"/api/streams/{main4}", s["admin"])
    assert api.post("/api/academics/default-streams", s["admin"]).get_json() == {"created": 1}   # only the grade with no class
    assert _names(api, s["admin"], f"/api/streams?grade_id={g4}") == ["A"]                      # a grade that has a class is untouched
    assert api.post("/api/academics/default-streams", s["admin"]).get_json() == {"created": 0}  # safe to repeat
    j, _, _ = create_account(api, s["admin"], role="STUDENT", first_name="Solo", second_name="Kid", admission_number="9", grade_id=g9)
    assert j["user"]["stream_name"] == "Main"                  # a grade with one class puts new learners straight into it


def test_cbc_setup_builds_exactly_the_subjects_you_specified_with_short_names(api, super_token):
    _, _, tok, _ = make_school(api, super_token)
    api.post("/api/subjects", tok, json={"name": "Mathematics", "code": "MATH"})            # the school already had its own
    r = api.post("/api/academics/cbc-levels", tok).get_json()
    assert r["added"] == 13 and r["streams"] == 13
    grades = {x["name"]: x["id"] for x in api.get("/api/grades", tok).get_json()}
    subjects = {x["id"]: x for x in api.get("/api/subjects", tok).get_json()}
    for grade, expected in CBC_CURRICULUM.items():
        got = sorted(subjects[i]["name"] for i in api.get(f"/api/grades/{grades[grade]}/subjects", tok).get_json())
        assert got == sorted(expected), grade
    by_name = {x["name"]: x for x in subjects.values()}
    for name, short in SHORT_NAMES.items():
        if name != "Mathematics":
            assert by_name[name]["short_name"] == short and by_name[name]["code"] == short
    assert by_name["Mathematics"]["short_name"] == "MATH" and len([x for x in subjects.values() if x["name"] == "Mathematics"]) == 1
    assert _names(api, tok, f"/api/streams?grade_id={grades['Grade 8']}") == ["Main"]
    again = api.post("/api/academics/cbc-subjects", tok).get_json()
    assert again["added"] == 0 and again["links"] == 0


def test_everything_listed_can_be_edited_with_sensible_checks(api, super_token):
    s = setup_school(api, super_token)
    a, g4, math, eng = s["admin"], s["grade"], s["math"], s["eng"]
    g5 = api.post("/api/grades", a, json={"name": "Grade 5", "order_index": 5}).get_json()
    assert api.put(f"/api/grades/{g5['id']}", a, json={"name": "Grade Five", "order_index": 6}).get_json()["name"] == "Grade Five"
    assert api.put(f"/api/grades/{g5['id']}", a, json={"name": "grade 4"}).status_code == 400            # duplicate
    st = s["stream"]
    assert api.put(f"/api/streams/{st['id']}", a, json={"name": "East"}).get_json()["name"] == "East"
    main = next(x for x in api.get(f"/api/streams?grade_id={g4['id']}", a).get_json() if x["name"] == "Main")
    assert api.put(f"/api/streams/{main['id']}", a, json={"name": "east"}).status_code == 400
    r = api.put(f"/api/subjects/{math['id']}", a, json={"name": "Maths", "short_name": "mat"}).get_json()
    assert r["name"] == "Maths" and r["short_name"] == "MAT" and r["code"] == "MAT"
    assert api.put(f"/api/subjects/{eng['id']}", a, json={"short_name": "mat"}).status_code == 400       # short names stay unique
    assert api.put(f"/api/subjects/{eng['id']}", a, json={"name": " "}).status_code == 400
    band = api.get("/api/performance-bands", a).get_json()[-1]
    assert api.put(f"/api/performance-bands/{band['id']}", a, json={"label": "Top", "min_score": 85}).get_json()["min_score"] == 85
    assert api.put(f"/api/performance-bands/{band['id']}", a, json={"min_score": 120}).status_code == 400
    rem = api.post("/api/remarks", a, json={"text": "Good"}).get_json()
    assert api.put(f"/api/remarks/{rem['id']}", a, json={"text": "Very good"}).get_json()["text"] == "Very good"
    _, ttok = _staff(api, s, "Plain")
    assert api.put(f"/api/subjects/{math['id']}", ttok, json={"name": "Hack"}).status_code == 403
    assert api.put(f"/api/grades/{g5['id']}", ttok, json={"name": "Hack"}).status_code == 403


def test_class_teacher_can_fill_every_subject_of_their_class_and_a_subject_teacher_only_their_own(api, super_token):
    s = setup_school(api, super_token)
    g, stream_a = s["grade"]["id"], s["stream"]["id"]
    main = next(x["id"] for x in api.get(f"/api/streams?grade_id={g}", s["admin"]).get_json() if x["name"] == "Main")
    kid_a, kid_m = _kid(api, s, "Ann", "1", stream_a), _kid(api, s, "Ben", "2", main)
    exam = api.post("/api/exams", s["admin"], json={"name": "T1"}).get_json()
    sub_id, sub_tok = _staff(api, s, "Subject")
    api.put(f"/api/staff/{sub_id}/assignments", s["admin"], json={"assignments": [{"grade_id": g, "stream_id": stream_a, "subject_id": s["math"]["id"]}]})
    _, cls_tok = _staff(api, s, "Class", home_grade_id=g, home_stream_id=stream_a)
    # subject teacher: Mathematics in A only
    assert _save(api, sub_tok, s, exam, s["math"], stream_a, [{"student_id": kid_a, "score": 60}]).status_code == 200
    assert _save(api, sub_tok, s, exam, s["eng"], stream_a, [{"student_id": kid_a, "score": 60}]).status_code == 403
    assert _save(api, sub_tok, s, exam, s["math"], main, [{"student_id": kid_m, "score": 60}]).status_code == 403
    assert {a["source"] for a in api.get("/api/me/assignments", sub_tok).get_json()} == {"assigned"}
    # class teacher: every subject of class A, nothing in class Main
    for subj in (s["math"], s["eng"]):
        assert _save(api, cls_tok, s, exam, subj, stream_a, [{"student_id": kid_a, "score": 70}]).status_code == 200
    assert _save(api, cls_tok, s, exam, s["eng"], main, [{"student_id": kid_m, "score": 70}]).status_code == 403
    mine = api.get("/api/me/assignments", cls_tok).get_json()
    assert {(a["subject_name"], a["source"]) for a in mine} == {("Mathematics", "class_teacher"), ("English", "class_teacher")}
    # both can still look at everything else, read-only
    for tok in (sub_tok, cls_tok):
        assert api.get(f"/api/marklist?exam_id={exam['id']}&grade_id={g}", tok).status_code == 200
    # reminders: the class teacher is only nagged about subjects nobody else is assigned to
    items = api.get("/api/notifications", cls_tok).get_json()["items"]
    assert {i["subject"] for i in items} <= {"English"}
    assert api.get("/api/dashboard/summary", cls_tok).get_json()["class_teacher_of"] == "Grade 4 A"


def test_teachers_can_compare_one_subject_across_classes_read_only(api, super_token):
    s = setup_school(api, super_token)
    g, stream_a = s["grade"]["id"], s["stream"]["id"]
    main = next(x["id"] for x in api.get(f"/api/streams?grade_id={g}", s["admin"]).get_json() if x["name"] == "Main")
    a1, a2, m1 = _kid(api, s, "Ann", "1", stream_a), _kid(api, s, "Amy", "2", stream_a), _kid(api, s, "Ben", "3", main)
    exam = api.post("/api/exams", s["admin"], json={"name": "T1"}).get_json()
    tid, ttok = _staff(api, s, "Maths")
    api.put(f"/api/staff/{tid}/assignments", s["admin"], json={"assignments": [{"grade_id": g, "stream_id": stream_a, "subject_id": s["math"]["id"]}]})
    _save(api, s["admin"], s, exam, s["math"], stream_a, [{"student_id": a1, "score": 80}, {"student_id": a2, "score": 60}])
    _save(api, s["admin"], s, exam, s["math"], main, [{"student_id": m1, "score": 50}])
    r = api.get(f"/api/analytics/compare?exam_id={exam['id']}&subject_id={s['math']['id']}", ttok).get_json()
    by = {x["stream"]: x for x in r["rows"]}
    assert by["A"]["mean_pct"] == 70 and by["A"]["total"] == 140 and by["A"]["highest"] == 80 and by["A"]["lowest"] == 60
    assert by["A"]["mine"] is True and by["Main"]["mine"] is False and by["Main"]["mean_pct"] == 50
    assert by["A"]["teachers"] == ["Maths Tee"] and r["overall"]["learners"] == 3
    assert api.get(f"/api/analytics/compare?exam_id={exam['id']}&subject_id={s['math']['id']}&grade_id={g}", s["admin"]).status_code == 200
    assert api.get(f"/api/analytics/compare?exam_id=x&subject_id=y", ttok).status_code == 400
    j, pw, stok = create_account(api, s["admin"], role="STUDENT", first_name="Stu", second_name="Dent", admission_number="9", grade_id=g, stream_id=stream_a)
    api.post("/api/auth/change-password", stok, json={"current_password": pw, "new_password": "StudPass1"})
    assert api.get(f"/api/analytics/compare?exam_id={exam['id']}&subject_id={s['math']['id']}", api.login(j["credentials"]["email"], "StudPass1")).status_code == 403
    # a teacher cannot change anyone else's marks from the comparison, or anywhere else
    assert _save(api, ttok, s, exam, s["math"], main, [{"student_id": m1, "score": 99}]).status_code == 403
    # marklist spreadsheets use the short names
    res = api.get(f"/api/marklist/export?exam_id={exam['id']}&grade_id={g}", s["admin"])
    header = [c.value for c in load_workbook(io.BytesIO(res.data)).active[2]]
    assert "MATH" in header and "Mathematics" not in header
