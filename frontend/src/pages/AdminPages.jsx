import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Save, KeyRound, FileText, Pencil, Eye, EyeOff, ArrowRight, MessageSquareQuote } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useQuery, optimistic } from "../lib/query";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/Toast";
import { cn, fmtDate, ROLE_LABEL } from "../lib/format";
import { Page, Card, Btn, Input, Select, Textarea, Badge, Empty, Spinner, Modal, ErrorNote, Avatar, Tabs } from "../components/ui";
import ActivityFeed, { ACTIVITY_CATEGORIES } from "../components/ActivityFeed";

/* ---------------- Teacher access ---------------- */
export function Access() {
  const toast = useToast();
  const [sp] = useSearchParams();
  const teachers = useQuery("/accounts?role=TEACHER").data;
  const educators = useQuery("/accounts?role=EDUCATOR").data;
  const staff = teachers && educators ? [...teachers, ...educators] : null;
  const grades = useQuery("/grades").data || [];
  const subjects = useQuery("/subjects").data || [];
  const [selId, setSelId] = useState(sp.get("staff") || "");
  const sel = staff?.find((s) => s.id === selId) || null;
  const [list, setList] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [d, setD] = useState({ grade_id: "", stream_id: "", subject_id: "" });
  const [editing, setEditing] = useState(null);
  const streams = useQuery(d.grade_id ? `/streams?grade_id=${d.grade_id}` : null).data || [];
  const mapped = useQuery(d.grade_id ? `/grades/${d.grade_id}/subjects` : null).data;
  const subjectOptions = mapped && mapped.length ? subjects.filter((s) => mapped.includes(s.id)) : subjects;
  const [home, setHome] = useState({ grade_id: "", stream_id: "" });
  const homeStreams = useQuery(home.grade_id ? `/streams?grade_id=${home.grade_id}` : null).data || [];

  useEffect(() => { if (!selId) return; setDirty(false); setEditing(null); api.get(`/staff/${selId}/assignments`).then(setList); }, [selId]);
  useEffect(() => { if (sel) setHome({ grade_id: sel.home_grade_id || "", stream_id: sel.home_stream_id || "" }); }, [sel?.id, sel?.home_grade_id, sel?.home_stream_id]);

  const nameOf = (rows, id) => rows.find((x) => x.id === id)?.name;
  const commit = () => {
    if (!d.grade_id || !d.subject_id) return;
    const key = editing || `new-${Math.random()}`;
    const row = { ...d, stream_id: d.stream_id || null, grade_name: nameOf(grades, d.grade_id), subject_name: nameOf(subjects, d.subject_id), stream_name: streams.find((x) => x.id === d.stream_id)?.name, key };
    setList((l) => (editing ? l.map((x) => ((x.id || x.key) === editing ? row : x)) : [...l, row]));
    setEditing(null); setD({ grade_id: d.grade_id, stream_id: "", subject_id: "" }); setDirty(true);
  };
  const edit = (a) => { setEditing(a.id || a.key); setD({ grade_id: a.grade_id, stream_id: a.stream_id || "", subject_id: a.subject_id }); };
  const save = async () => {
    try {
      setList(await api.put(`/staff/${sel.id}/assignments`, { assignments: list.map(({ grade_id, stream_id, subject_id }) => ({ grade_id, stream_id, subject_id })) }));
      setDirty(false); toast.success("Subjects saved.");
    } catch (e) { toast.error(e.message); }
  };
  const saveHome = async () => {
    try { await api.put(`/accounts/${sel.id}`, { role: sel.role, home_grade_id: home.grade_id || "", home_stream_id: home.stream_id || "" }); toast.success("Class teacher saved."); }
    catch (e) { toast.error(e.message); }
  };
  if (!staff) return <Spinner />;
  return (
    <Page title="Teacher access" subtitle="Choose which subjects each teacher or educator teaches, and which class they are class teacher of. They cannot change this themselves.">
      <div className="grid lg:grid-cols-5 gap-6">
        <Card title="Teachers and educators" className="lg:col-span-2 self-start" pad={false}>
          {staff.length === 0 ? <Empty icon={KeyRound} title="No staff accounts yet" hint="Create teacher or educator accounts first." /> : (
            <ul className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto sms-scroll">
              {staff.map((s) => (
                <li key={s.id}><button onClick={() => setSelId(s.id)} className={cn("w-full text-left px-5 py-3 flex items-center gap-3 hover:bg-brand-50", sel?.id === s.id && "bg-brand-50")}>
                  <Avatar name={s.full_name} /><span className="min-w-0"><span className="block font-semibold truncate">{s.full_name}</span>
                    <span className="block text-xs text-slate-500">{ROLE_LABEL[s.role]}{s.home_grade_name ? ` · Class teacher of ${s.home_grade_name} ${s.home_stream_name || ""}` : " · Subject teacher"}</span></span></button></li>
              ))}
            </ul>
          )}
        </Card>
        <div className="lg:col-span-3 space-y-6">
          {!sel ? <Card><Empty icon={KeyRound} title="Pick someone from the list" hint="Then choose their subjects and, if they have one, their class." /></Card> : (
            <>
              <Card title={`Class teacher: ${sel.full_name}`}>
                <p className="text-sm text-slate-600 mb-3">A class teacher can enter marks for every subject of their class and sees all of its results, because they make sure everything is recorded. Leave this empty for a subject teacher, who only sees what they teach.</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Select label="Class teacher of grade" value={home.grade_id} onChange={(e) => setHome({ grade_id: e.target.value, stream_id: "" })}><option value="">Not a class teacher</option>{grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select>
                  <Select label="Class (stream)" value={home.stream_id} onChange={(e) => setHome({ ...home, stream_id: e.target.value })} disabled={!home.grade_id}><option value="">All classes in the grade</option>{homeStreams.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
                </div>
                <Btn className="mt-3" icon={Save} onClick={saveHome}>Save class teacher</Btn>
              </Card>
              <Card title={`Subjects ${sel.full_name} teaches`} action={dirty && <Badge tone="amber">Unsaved changes</Badge>}>
                <div className="grid sm:grid-cols-3 gap-3">
                  <Select label="Grade" value={d.grade_id} onChange={(e) => setD({ grade_id: e.target.value, stream_id: "", subject_id: "" })}><option value="">Choose</option>{grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select>
                  <Select label="Class (stream)" value={d.stream_id} onChange={(e) => setD({ ...d, stream_id: e.target.value })} disabled={!d.grade_id}><option value="">All classes</option>{streams.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
                  <Select label="Subject" value={d.subject_id} onChange={(e) => setD({ ...d, subject_id: e.target.value })} disabled={!d.grade_id}><option value="">Choose</option>{subjectOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
                </div>
                <div className="mt-3 flex gap-2">
                  <Btn variant="soft" icon={editing ? Pencil : Plus} onClick={commit} disabled={!d.grade_id || !d.subject_id}>{editing ? "Update row" : "Add to list"}</Btn>
                  {editing && <Btn variant="ghost" onClick={() => { setEditing(null); setD({ grade_id: "", stream_id: "", subject_id: "" }); }}>Cancel</Btn>}
                </div>
                <div className="mt-5">
                  {list.length === 0 ? <p className="text-sm text-slate-600 rounded-xl bg-slate-50 px-4 py-6 text-center">No subjects yet. {sel.home_grade_name ? "They can still enter marks for their own class." : "This person cannot enter marks anywhere."}</p> : (
                    <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                      {list.map((a) => (
                        <li key={a.id || a.key} className="px-4 py-2.5 flex items-center justify-between gap-2 text-sm">
                          <span><b>{a.subject_name}</b> · {a.grade_name} {a.stream_name || <span className="text-slate-500">(all classes)</span>}</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Btn size="sm" variant="outline" icon={Pencil} onClick={() => edit(a)} aria-label={`Edit ${a.subject_name} in ${a.grade_name}`}>Edit</Btn>
                            <button className="text-slate-400 hover:text-rose-600 p-1.5" aria-label="Remove" onClick={() => { setList(list.filter((x) => x !== a)); setDirty(true); }}><Trash2 size={16} /></button></span></li>
                      ))}
                    </ul>
                  )}
                </div>
                <Btn icon={Save} className="mt-4" onClick={save} disabled={!dirty}>Save subjects</Btn>
              </Card>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}

/* ---------------- Exams ---------------- */
const blankExam = { name: "", term: "", exam_date: "", marks_deadline: "" };
export function Exams() {
  const toast = useToast();
  const { data: rows } = useQuery("/exams");
  const [f, setF] = useState(null);
  const [error, setError] = useState("");
  const load = () => {};
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setError("");
    try {
      const body = { name: f.name, term: f.term, exam_date: f.exam_date || null, marks_deadline: f.marks_deadline || null };
      f.id ? await api.put(`/exams/${f.id}`, body) : await api.post("/exams", body);
      toast.success("Exam saved."); setF(null); load();
    } catch (e) { setError(e.message); }
  };
  const pub = async (e, on) => {
    if (on && !window.confirm(`Publish ${e.name}? Learners will be able to see their results, and teachers can no longer edit marks.`)) return;
    try { await optimistic(() => api.post(`/exams/${e.id}/publish`, { published: on }), [["/exams", (rows) => rows.map((x) => (x.id === e.id ? { ...x, is_published: on } : x))]]); toast.success(on ? "Exam published." : "Exam unpublished."); } catch (x) { toast.error(x.message); }
  };
  const del = async (e) => { if (!window.confirm(`Delete ${e.name}?`)) return; try { await optimistic(() => api.del(`/exams/${e.id}`), [["/exams", (rows) => rows.filter((x) => x.id !== e.id)]]); } catch (x) { toast.error(x.message); } };
  return (
    <Page title="Exams" subtitle="Create an exam, set when marks are due, then publish when results are ready for learners and parents."
      actions={<Btn icon={Plus} onClick={() => { setError(""); setF({ ...blankExam }); }}>New exam</Btn>}>
      {!rows ? <Spinner /> : rows.length === 0 ? <Card><Empty icon={FileText} title="No exams yet" hint="Create your first exam to start collecting marks." action={<Btn onClick={() => setF({ ...blankExam })}>Create an exam</Btn>} /></Card> : (
        <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {rows.map((e) => (
            <div key={e.id} className="bg-surface rounded-2xl shadow-soft ring-1 ring-slate-900/5 p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-display font-semibold text-lg truncate">{e.name}</h3>
                <p className="text-sm text-slate-500">{[e.term, e.exam_date && fmtDate(e.exam_date)].filter(Boolean).join(" · ") || "No date set"}</p></div>
                <Badge tone={e.is_published ? "green" : "amber"}>{e.is_published ? "Published" : "Open for marks"}</Badge></div>
              <p className="text-sm text-slate-600">Marks due: <b>{e.marks_deadline ? fmtDate(e.marks_deadline) : "no deadline"}</b></p>
              <div className="flex flex-wrap gap-2 mt-auto">
                <Btn size="sm" variant="outline" icon={Pencil} onClick={() => { setError(""); setF({ id: e.id, name: e.name, term: e.term || "", exam_date: e.exam_date || "", marks_deadline: e.marks_deadline || "" }); }}>Edit</Btn>
                {e.is_published ? <Btn size="sm" variant="soft" icon={EyeOff} onClick={() => pub(e, false)}>Unpublish</Btn> : <Btn size="sm" icon={Eye} onClick={() => pub(e, true)}>Publish</Btn>}
                <Btn size="sm" variant="dangerSoft" icon={Trash2} onClick={() => del(e)} aria-label="Delete"><span className="sr-only">Delete</span></Btn>
              </div>
            </div>
          ))}
        </div>
      )}
      {f && (
        <Modal title={f.id ? "Edit exam" : "New exam"} onClose={() => setF(null)} footer={<><Btn variant="ghost" onClick={() => setF(null)}>Cancel</Btn><Btn onClick={save}>Save</Btn></>}>
          <div className="space-y-4"><ErrorNote error={error} />
            <Input label="Exam name" required value={f.name} onChange={set("name")} placeholder="Term 2 Mid-term" />
            <Input label="Term" value={f.term} onChange={set("term")} placeholder="Term 2" />
            <div className="grid grid-cols-2 gap-3"><Input label="Exam date" type="date" value={f.exam_date} onChange={set("exam_date")} />
              <Input label="Marks due by" type="date" value={f.marks_deadline} onChange={set("marks_deadline")} hint="Teachers are reminded before this date." /></div>
          </div>
        </Modal>
      )}
    </Page>
  );
}

/* ---------------- Promote ---------------- */
export function Promote() {
  const toast = useToast();
  const [grades, setGrades] = useState(null);
  const [counts, setCounts] = useState({});
  const [target, setTarget] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/grades").then((g) => {
      setGrades(g);
      const t = {}; g.forEach((x, i) => (t[x.id] = g[i + 1]?.id || "GRADUATE")); setTarget(t);
    });
    api.get("/accounts?role=STUDENT").then((rows) => { const c = {}; rows.forEach((r) => (c[r.grade_id] = (c[r.grade_id] || 0) + 1)); setCounts(c); });
  }, []);
  const total = useMemo(() => Object.values(counts).reduce((a, b) => a + b, 0), [counts]);
  const go = async () => {
    if (!window.confirm("Promote all learners now? This moves every learner to the grade you chose. Recorded marks and report cards keep their original grade.")) return;
    setBusy(true);
    try {
      const moves = grades.filter((g) => target[g.id] !== "SKIP").map((g) => ({ from_grade_id: g.id, to_grade_id: target[g.id] === "GRADUATE" ? null : target[g.id] }));
      const r = await api.post("/promote", { moves });
      toast.success(`${r.moved} promoted, ${r.graduated} graduated.`);
      const rows = await api.get("/accounts?role=STUDENT"); const c = {}; rows.forEach((x) => (c[x.grade_id] = (c[x.grade_id] || 0) + 1)); setCounts(c);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  if (!grades) return <Spinner />;
  return (
    <Page title="Promote learners" subtitle="At the end of the year, move every class up in one step. Streams carry over by name. Learners in a grade marked Graduate are archived."
      actions={<Btn onClick={go} loading={busy} disabled={!total}>Promote {total} learners</Btn>}>
      {grades.length === 0 ? <Card><Empty title="No grades yet" /></Card> : (
        <Card pad={false}><ul className="divide-y divide-slate-100">
          {grades.map((g) => (
            <li key={g.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="sm:w-56"><p className="font-semibold">{g.name}</p><p className="text-xs text-slate-500">{counts[g.id] || 0} learner{counts[g.id] === 1 ? "" : "s"}</p></div>
              <ArrowRight className="text-slate-300 hidden sm:block" size={18} />
              <div className="sm:w-64"><Select value={target[g.id] || ""} onChange={(e) => setTarget({ ...target, [g.id]: e.target.value })} aria-label={`Where ${g.name} goes`}>
                <option value="SKIP">Leave in {g.name}</option>
                {grades.filter((x) => x.id !== g.id).map((x) => <option key={x.id} value={x.id}>Move to {x.name}</option>)}
                <option value="GRADUATE">Graduate and archive</option></Select></div>
            </li>
          ))}</ul></Card>
      )}
    </Page>
  );
}

/* ---------------- Remarks bank ---------------- */
export function Remarks() {
  const toast = useToast();
  const { data: rows } = useQuery("/remarks");
  const subjects = useQuery("/subjects").data || [];
  const [f, setF] = useState({ text: "", subject_id: "", band_code: "" });
  const [ed, setEd] = useState(null);
  const add = async (e) => {
    e.preventDefault();
    const draft = { ...f };
    setF({ text: "", subject_id: draft.subject_id, band_code: "" });
    try {
      await optimistic(() => api.post("/remarks", draft), [["/remarks", (list) => [{ id: `tmp-${Date.now()}`, subject_id: draft.subject_id || null, band_code: null, text: draft.text }, ...list]]]);
      toast.success("Remark added.");
    } catch (x) { toast.error(x.message); setF(draft); }
  };
  const del = async (r) => {
    try { await optimistic(() => api.del(`/remarks/${r.id}`), [["/remarks", (list) => list.filter((x) => x.id !== r.id)]]); } catch (x) { toast.error(x.message); }
  };
  const saveEdit = async () => {
    const r = ed;
    try {
      await optimistic(() => api.put(`/remarks/${r.id}`, { text: r.text, subject_id: r.subject_id || null }), [["/remarks", (list) => list.map((x) => (x.id === r.id ? { ...x, text: r.text, subject_id: r.subject_id || null } : x))]]);
      setEd(null); toast.success("Remark saved.");
    } catch (x) { toast.error(x.message); }
  };
  const name = (id) => subjects.find((s) => s.id === id)?.name || "Any subject";
  return (
    <Page title="Remarks bank" subtitle="Ready-made comments teachers can pick from while entering marks, so feedback is quick and consistent.">
      <div className="grid xl:grid-cols-3 gap-6">
        <Card title="Add a remark" className="self-start">
          <form className="space-y-3" onSubmit={add}>
            <Textarea label="Remark" required value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="Shows excellent understanding. Keep it up." maxLength={300} />
            <Select label="Subject" value={f.subject_id} onChange={(e) => setF({ ...f, subject_id: e.target.value })}><option value="">Any subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            <Btn type="submit" icon={Plus} className="w-full">Add remark</Btn>
          </form>
        </Card>
        <Card title="All remarks" className="xl:col-span-2" pad={false}>
          {!rows ? <Spinner /> : rows.length === 0 ? <Empty icon={MessageSquareQuote} title="No remarks yet" hint="Add common comments and teachers will see them as suggestions." /> : (
            <ul className="divide-y divide-slate-100">{rows.map((r) => (
              <li key={r.id} className="px-5 py-3 flex items-start justify-between gap-3"><div><p>{r.text}</p><Badge tone="brand" className="mt-1">{name(r.subject_id)}</Badge></div>
                <span className="flex items-center gap-1 shrink-0">
                  <Btn size="sm" variant="outline" icon={Pencil} onClick={() => setEd({ ...r })} aria-label="Edit remark">Edit</Btn>
                  <button className="text-slate-400 hover:text-rose-600 p-1.5" aria-label="Delete remark" onClick={() => del(r)}><Trash2 size={16} /></button></span></li>))}</ul>
          )}
        </Card>
      </div>
      {ed && (
        <Modal title="Edit remark" onClose={() => setEd(null)} footer={<><Btn variant="ghost" onClick={() => setEd(null)}>Cancel</Btn><Btn onClick={saveEdit}>Save changes</Btn></>}>
          <div className="space-y-3">
            <Textarea label="Remark" value={ed.text} onChange={(e) => setEd({ ...ed, text: e.target.value })} maxLength={300} />
            <Select label="Subject" value={ed.subject_id || ""} onChange={(e) => setEd({ ...ed, subject_id: e.target.value })}><option value="">Any subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </div>
        </Modal>
      )}
    </Page>
  );
}

/* ---------------- Activity ---------------- */
export function Activity() {
  const { user } = useAuth();
  const isSuper = user.role === "SUPER_ADMIN";
  const [cat, setCat] = useState("all");
  const [sid, setSid] = useState("");
  const schools = useQuery(isSuper ? "/super/schools" : null).data || [];
  const { data: items } = useQuery(isSuper ? `/super/activity${sid ? `?school_id=${sid}` : ""}` : "/activity");
  const shown = useMemo(() => (items || []).filter((i) => cat === "all" || i.category === cat), [items, cat]);
  return (
    <Page title={isSuper ? "Platform activity" : user.role === "SCHOOL_ADMIN" ? "Activity" : "My activity"} subtitle="Who did what, and exactly when. Times are shown in your own timezone.">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={cat} onChange={setCat} tabs={[{ value: "all", label: "Everything" }, ...ACTIVITY_CATEGORIES.filter((c) => isSuper || c.value !== "platform")]} />
        {isSuper && <div className="w-56"><Select value={sid} onChange={(e) => setSid(e.target.value)} aria-label="School"><option value="">All schools</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></div>}
      </div>
      <Card>{!items ? <Spinner /> : <ActivityFeed items={shown} empty="Actions like signing in, saving marks and creating accounts will be listed here." />}</Card>
    </Page>
  );
}
