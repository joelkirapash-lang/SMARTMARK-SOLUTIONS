"""Who may enter marks for what.
A subject teacher may enter marks only for the grade, stream and subject an admin assigned.
A class teacher (home grade, and stream if set) may also enter marks for every subject of their own class,
because they are the one making sure every mark is recorded. Everyone else's work stays read-only to them."""
from types import SimpleNamespace as NS

from app.models import User, Subject, GradeSubject, TeacherAssignment, STAFF_ROLES


def _grade_subject_ids(school_id, grade_id):
    ids = [r.subject_id for r in GradeSubject.query.filter_by(school_id=school_id, grade_id=grade_id)]
    return ids or [s.id for s in Subject.query.filter_by(school_id=school_id)]


def _implied(user, have):
    out = []
    if user.role in STAFF_ROLES and user.home_grade_id:
        for sid in _grade_subject_ids(user.school_id, user.home_grade_id):
            if (user.home_grade_id, user.home_stream_id, sid) not in have:
                out.append(NS(id=None, teacher_id=user.id, grade_id=user.home_grade_id, stream_id=user.home_stream_id,
                              subject_id=sid, source="class_teacher"))
    return out


def assignments_for(user):
    """Everything this person may enter marks for: assigned subjects plus their own class."""
    rows = [NS(id=a.id, teacher_id=user.id, grade_id=a.grade_id, stream_id=a.stream_id, subject_id=a.subject_id, source="assigned")
            for a in TeacherAssignment.query.filter_by(school_id=user.school_id, teacher_id=user.id)]
    have = {(r.grade_id, r.stream_id, r.subject_id) for r in rows}
    return rows + _implied(user, have)


def _covered(row, explicit):
    return any(o.grade_id == row.grade_id and o.subject_id == row.subject_id
               and (o.stream_id is None or o.stream_id == row.stream_id) for o in explicit)


def pending_rows(user):
    """What to nag this person about: their assigned subjects, plus class subjects nobody else is assigned to."""
    rows = assignments_for(user)
    others = TeacherAssignment.query.filter(TeacherAssignment.school_id == user.school_id,
                                            TeacherAssignment.teacher_id != user.id).all()
    return [r for r in rows if r.source == "assigned" or not _covered(r, others)]


def all_assignments(school_id):
    explicit = TeacherAssignment.query.filter_by(school_id=school_id).all()
    rows = list(explicit)
    for u in User.query.filter(User.school_id == school_id, User.role.in_(STAFF_ROLES),
                               User.home_grade_id.isnot(None), User.status == "ACTIVE"):
        rows += [r for r in _implied(u, set()) if not _covered(r, explicit)]
    return rows


def scope_for(rows, grade_id, subject_id):
    """None: not allowed. True: every stream. set: only these stream ids."""
    hit = [r for r in rows if r.grade_id == grade_id and r.subject_id == subject_id]
    if not hit:
        return None
    if any(r.stream_id is None for r in hit):
        return True
    return {r.stream_id for r in hit}
