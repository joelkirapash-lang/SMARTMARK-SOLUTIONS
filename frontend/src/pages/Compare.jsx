import { useEffect, useState } from "react";
import { Scale, Eye } from "lucide-react";
import { qs } from "../lib/api";
import { useQuery } from "../lib/query";
import { useAuth } from "../context/AuthContext";
import { cn, bandStyle } from "../lib/format";
import { Page, Card, Select, Badge, Empty, Spinner } from "../components/ui";
import { Bars } from "../components/charts";

export default function Compare() {
  const { user } = useAuth();
  const isAdmin = user.role === "SCHOOL_ADMIN";
  const exams = useQuery("/exams").data || [];
  const subjects = useQuery("/subjects").data || [];
  const grades = useQuery("/grades").data || [];
  const mine = useQuery(isAdmin ? null : "/me/assignments").data || [];
  const [e, setE] = useState(""); const [s, setS] = useState(""); const [g, setG] = useState("");
  useEffect(() => { if (!e && exams.length) setE(exams[0].id); }, [exams, e]);
  useEffect(() => { if (!s && mine.length) setS(mine[0].subject_id); }, [mine, s]);
  const { data, loading, error } = useQuery(e && s ? `/analytics/compare${qs({ exam_id: e, subject_id: s, grade_id: g })}` : null);
  const label = (r) => `${r.grade || ""} ${r.stream || ""}`.trim();
  return (
    <Page title="Compare classes" subtitle="Pick a subject and see how every class did, side by side. This is for looking only: marks can be changed only in the classes assigned to you.">
      <Card><div className="grid sm:grid-cols-3 gap-3">
        <Select label="Exam" value={e} onChange={(x) => setE(x.target.value)}><option value="">Choose an exam</option>{exams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <Select label="Subject" value={s} onChange={(x) => setS(x.target.value)}><option value="">Choose a subject</option>{subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <Select label="Grade" value={g} onChange={(x) => setG(x.target.value)}><option value="">All grades</option>{grades.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
      </div></Card>
      <p className="text-sm text-slate-600 flex items-center gap-2"><Eye size={16} className="text-brand-600" />Read-only view. Marks can only be changed in the classes assigned to you.</p>
      {!e || !s ? <Card><Empty icon={Scale} title="Choose an exam and a subject" hint="The classes appear here with their totals and means." /></Card>
        : error ? <Card><Empty title="Can't show this comparison" hint={error.message} /></Card>
        : loading || !data ? <Spinner /> : data.rows.length === 0 ? <Card><Empty icon={Scale} title="No marks for this subject yet" hint="Once teachers save marks for this exam, the classes are compared here." /></Card> : (
          <>
            <div className="grid xl:grid-cols-3 gap-6">
              <Card title={`${data.subject.name}: mean score by class`} className="xl:col-span-2">
                <Bars data={data.rows.map((r) => ({ name: label(r), mean: r.mean_pct }))} nameKey="name" dataKey="mean" unit="%" />
              </Card>
              <Card title="All classes together" className="self-start">
                <p className="font-display text-4xl font-semibold">{data.overall.mean_pct ?? "–"}%</p>
                <p className="text-sm text-slate-600 mt-1">{data.overall.learners} learners · {data.exam.name}</p>
                {data.overall.band && <span className={cn("mt-3 inline-block rounded-md px-2.5 py-1 text-sm font-bold ring-1", bandStyle(data.overall.band))}>{data.overall.band}</span>}
              </Card>
            </div>
            <Card title="Class by class" pad={false}>
              <div className="overflow-x-auto sms-scroll">
                <table className="w-full text-sm min-w-[720px]">
                  <thead><tr className="text-left text-slate-600 bg-slate-50">
                    <th className="px-5 py-2.5">Class</th><th className="px-3 py-2.5">Taught by</th><th className="px-3 py-2.5 text-right">Learners</th>
                    <th className="px-3 py-2.5 text-right">Total</th><th className="px-3 py-2.5 text-right">Mean score</th><th className="px-3 py-2.5 text-right">Mean %</th>
                    <th className="px-3 py-2.5 text-right">Highest</th><th className="px-3 py-2.5 text-right">Lowest</th><th className="px-5 py-2.5">Level</th></tr></thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={`${r.grade_id}-${r.stream_id}`} className={cn("border-t border-slate-100", r.mine && "bg-brand-50")}>
                        <td className="px-5 py-2.5 font-semibold">{label(r)} {r.mine && <Badge tone="brand">Your class</Badge>}</td>
                        <td className="px-3 py-2.5 text-slate-600">{r.teachers.length ? r.teachers.join(", ") : "–"}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{r.learners}</td><td className="px-3 py-2.5 text-right tabular-nums">{r.total}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{r.mean_score}</td><td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.mean_pct}%</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{r.highest}</td><td className="px-3 py-2.5 text-right tabular-nums">{r.lowest}</td>
                        <td className="px-5 py-2.5">{r.band && <span className={cn("rounded-md px-2 py-0.5 text-xs font-bold ring-1", bandStyle(r.band))}>{r.band}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
    </Page>
  );
}
