"""default classes and cbc subjects

Every grade without a class gets one called Main (learners and marks that had no class move into it),
and the Kenya CBC subjects for each existing grade are added with short names. Only gaps are filled:
nothing is renamed, re-coded or removed, and grades that already have a class are never touched.

Revision ID: 965bdeacc141
Revises: 3023d36312cc
"""
import uuid
from datetime import datetime, timezone

import sqlalchemy as sa
from alembic import op

from app.cbc import plan_subjects

revision = "965bdeacc141"
down_revision = "3023d36312cc"
branch_labels = None
depends_on = None

S, D = sa.String, sa.DateTime(timezone=True)
grades_t = sa.table("grades", sa.column("id", S), sa.column("school_id", S), sa.column("name", S), sa.column("is_archived", sa.Boolean))
streams_t = sa.table("streams", sa.column("id", S), sa.column("school_id", S), sa.column("grade_id", S), sa.column("name", S),
                     sa.column("created_at", D), sa.column("updated_at", D))
users_t = sa.table("users", sa.column("school_id", S), sa.column("role", S), sa.column("grade_id", S), sa.column("stream_id", S))
marks_t = sa.table("marks", sa.column("school_id", S), sa.column("grade_id", S), sa.column("stream_id", S))
subjects_t = sa.table("subjects", sa.column("id", S), sa.column("school_id", S), sa.column("name", S), sa.column("code", S),
                      sa.column("created_at", D), sa.column("updated_at", D))
gs_t = sa.table("grade_subjects", sa.column("id", S), sa.column("school_id", S), sa.column("grade_id", S), sa.column("subject_id", S),
                sa.column("created_at", D), sa.column("updated_at", D))


def upgrade():
    conn = op.get_bind()
    now = datetime.now(timezone.utc)
    grades = [r for r in conn.execute(sa.select(grades_t.c.id, grades_t.c.school_id, grades_t.c.name, grades_t.c.is_archived)).fetchall() if not r[3]]

    # 1. a default class for every grade that has none
    has_stream = {r[0] for r in conn.execute(sa.select(streams_t.c.grade_id)).fetchall()}
    created = [(str(uuid.uuid4()), gid, school_id) for gid, school_id, _, _ in grades if gid not in has_stream]
    if created:
        op.bulk_insert(streams_t, [{"id": sid, "school_id": sc, "grade_id": gid, "name": "Main", "created_at": now, "updated_at": now}
                                   for sid, gid, sc in created])
    for sid, gid, sc in created:
        conn.execute(sa.update(users_t).where(sa.and_(users_t.c.school_id == sc, users_t.c.role == "STUDENT", users_t.c.grade_id == gid,
                                                      users_t.c.stream_id.is_(None))).values(stream_id=sid))
        conn.execute(sa.update(marks_t).where(sa.and_(marks_t.c.school_id == sc, marks_t.c.grade_id == gid,
                                                      marks_t.c.stream_id.is_(None))).values(stream_id=sid))

    # 2. CBC subjects (with short names) for the grades each school already has
    by_school = {}
    for gid, school_id, name, _ in grades:
        by_school.setdefault(school_id, []).append((gid, name))
    for school_id, glist in by_school.items():
        subs = [tuple(r) for r in conn.execute(sa.select(subjects_t.c.id, subjects_t.c.name, subjects_t.c.code)
                                               .where(subjects_t.c.school_id == school_id)).fetchall()]
        mapped = {tuple(r) for r in conn.execute(sa.select(gs_t.c.grade_id, gs_t.c.subject_id).where(gs_t.c.school_id == school_id)).fetchall()}
        to_create, to_map = plan_subjects(glist, subs, mapped)
        new_subjects = []
        for name, code, gids in to_create:
            sid = str(uuid.uuid4())
            new_subjects.append({"id": sid, "school_id": school_id, "name": name, "code": code, "created_at": now, "updated_at": now})
            to_map.extend((sid, g) for g in gids)
        if new_subjects:
            op.bulk_insert(subjects_t, new_subjects)
        if to_map:
            op.bulk_insert(gs_t, [{"id": str(uuid.uuid4()), "school_id": school_id, "grade_id": g, "subject_id": s, "created_at": now, "updated_at": now}
                                  for s, g in to_map])


def downgrade():
    pass  # data only; nothing to undo
