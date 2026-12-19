import React, { useEffect, useState } from 'react';
import { Clock, Plus, CheckCircle2, XCircle } from 'lucide-react';
import { apiRequest } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate } from '../../types';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  StatusText,
  Textarea,
  useToast,
} from '../../components/ui/Primitives';

interface Question {
  id: string;
  category: string;
  prompt: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
}

interface Attempt {
  id: string;
  completedAt: string;
  durationSeconds: number;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
}

export function PracticeTestsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);

  const [quizActive, setQuizActive] = useState(false);
  const [startedAt, setStartedAt] = useState('');
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [review, setReview] = useState<Array<{ questionId: string; prompt: string; options: string[]; selectedIndex: number; correctIndex: number; isCorrect: boolean; explanation: string }> | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [qForm, setQForm] = useState({
    category: 'Road Signs',
    prompt: '',
    opt0: '',
    opt1: '',
    opt2: '',
    opt3: '',
    correctIndex: 0,
    explanation: '',
  });

  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    try {
      const [qs, atts] = await Promise.all([
        apiRequest<Question[]>('/practice/questions'),
        apiRequest<Attempt[]>('/practice/attempts'),
      ]);
      setQuestions(qs);
      setAttempts(atts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!quizActive) return;
    const t = setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [quizActive]);

  const startQuiz = () => {
    setAnswers({});
    setReview(null);
    setLastScore(null);
    setStartedAt(new Date().toISOString());
    setSecondsElapsed(0);
    setQuizActive(true);
  };

  const submitQuiz = async () => {
    const activeQs = questions.slice(0, 12);
    try {
      const res = await apiRequest<{
        attempt: Attempt;
        review: NonNullable<typeof review>;
      }>('/practice/attempts', {
        method: 'POST',
        body: JSON.stringify({
          startedAt,
          durationSeconds: Math.max(1, secondsElapsed),
          answers: activeQs.map((q) => ({ questionId: q.id, selectedIndex: answers[q.id] ?? -1 })),
        }),
      });
      setQuizActive(false);
      setReview(res.review);
      setLastScore(res.attempt.scorePercent);
      toast(`Test scored: ${res.attempt.scorePercent}%`, 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to score test.', 'error');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/practice/questions', {
        method: 'POST',
        body: JSON.stringify({
          category: qForm.category,
          prompt: qForm.prompt,
          options: [qForm.opt0, qForm.opt1, qForm.opt2, qForm.opt3].filter((s) => s.trim()),
          correctIndex: Number(qForm.correctIndex),
          explanation: qForm.explanation,
        }),
      });
      toast('Question added to bank.', 'success');
      setAddOpen(false);
      setQForm({ category: 'Road Signs', prompt: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0, explanation: '' });
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to add question.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  const activeQs = questions.slice(0, 12);
  const mins = Math.floor(secondsElapsed / 60);
  const secs = secondsElapsed % 60;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learner’s Licence Practice Tests"
        description="Road signs and traffic rules MCQs with timer, scoring, explanations, and unlimited attempts."
        actions={
          <>
            {canManage && <Button variant="secondary" onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Question</Button>}
            {!quizActive && <Button onClick={startQuiz}>Start Timed Test</Button>}
          </>
        }
      />

      <div className="p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
        Readiness disclaimer: Practice scores are internal study indicators only and do not represent official RTO pass criteria.
      </div>

      {quizActive && (
        <Card className="p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Active Practice Session ({activeQs.length} Questions)</h2>
            <span className="inline-flex items-center gap-1.5 font-mono text-sm text-blue-800 tabular-nums">
              <Clock className="w-4 h-4" /> {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
          </div>
          <div className="space-y-6">
            {activeQs.map((q, idx) => (
              <div key={q.id} className="space-y-2.5">
                <p className="text-sm font-medium text-slate-900">
                  {idx + 1}. {q.prompt} <span className="text-xs font-normal text-slate-500">· {q.category}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => {
                    const checked = answers[q.id] === oIdx;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => setAnswers({ ...answers, [q.id]: oIdx })}
                        className={`text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors cursor-pointer ${
                          checked ? 'bg-blue-50 border-blue-600 text-blue-900 font-medium' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <Button variant="secondary" onClick={() => setQuizActive(false)}>Cancel</Button>
            <Button onClick={() => void submitQuiz()}>Submit & Score Test</Button>
          </div>
        </Card>
      )}

      {review && lastScore !== null && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-lg font-semibold text-slate-900">Result: <span className="font-mono tabular-nums">{lastScore}%</span></h2>
            <Button size="sm" onClick={startQuiz}>Retake Test</Button>
          </div>
          <div className="space-y-3">
            {review.map((r, i) => (
              <div key={r.questionId} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 text-sm space-y-1">
                <p className="font-medium text-slate-900 flex items-center gap-2">
                  {r.isCorrect ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                  {i + 1}. {r.prompt}
                </p>
                <p className="text-xs text-slate-600">
                  Correct answer: <strong>{r.options[r.correctIndex]}</strong> — {r.explanation}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Attempt History</h2>
        {attempts.length === 0 ? (
          <EmptyState title="No attempts yet" description="Start a timed practice test above to build your readiness history." />
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Correct</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4 font-mono text-xs">{formatDate(a.completedAt)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{a.scorePercent}%</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{a.correctCount}/{a.totalQuestions}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{a.durationSeconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {canManage && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Question Bank ({questions.length})</h2>
          <Card className="divide-y divide-slate-100">
            {questions.map((q) => (
              <div key={q.id} className="p-4 text-sm">
                <p className="font-medium text-slate-900">{q.prompt}</p>
                <p className="text-xs text-slate-500 mt-1">{q.category} · Answer: {q.correctIndex !== undefined ? q.options[q.correctIndex] : '—'}</p>
              </div>
            ))}
          </Card>
        </section>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Practice Question">
        <form onSubmit={handleAddQuestion} className="space-y-4">
          <Select label="Category" value={qForm.category} onChange={(e) => setQForm({ ...qForm, category: e.target.value })}>
            <option value="Road Signs">Road Signs</option>
            <option value="Traffic Rules">Traffic Rules</option>
            <option value="Safety">Safety</option>
          </Select>
          <Textarea label="Question Prompt" required value={qForm.prompt} onChange={(e) => setQForm({ ...qForm, prompt: e.target.value })} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Option 1" required value={qForm.opt0} onChange={(e) => setQForm({ ...qForm, opt0: e.target.value })} />
            <Input label="Option 2" required value={qForm.opt1} onChange={(e) => setQForm({ ...qForm, opt1: e.target.value })} />
            <Input label="Option 3" required value={qForm.opt2} onChange={(e) => setQForm({ ...qForm, opt2: e.target.value })} />
            <Input label="Option 4" required value={qForm.opt3} onChange={(e) => setQForm({ ...qForm, opt3: e.target.value })} />
          </div>
          <Select label="Correct Option" value={qForm.correctIndex} onChange={(e) => setQForm({ ...qForm, correctIndex: Number(e.target.value) })}>
            <option value={0}>Option 1</option>
            <option value={1}>Option 2</option>
            <option value={2}>Option 3</option>
            <option value={3}>Option 4</option>
          </Select>
          <Textarea label="Explanation" required value={qForm.explanation} onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit">Add Question</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- MODULE 8: RTO MANAGEMENT ---
export function RtoPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [records, setRecords] = useState<Array<{
    id: string;
    learnerName: string;
    vehicleCategory: string;
    applicationStatus: string;
    llNumber?: string;
    llIssueDate?: string;
    llExpiryDate?: string;
    eligibleDate?: string | null;
    isEligibleForTest: boolean;
    testDate?: string;
    instructorName?: string;
    vehicleRegistration?: string;
    attemptNumber: number;
    result: string;
    licenceNumber?: string;
  }>>([]);
  const [learners, setLearners] = useState<Array<{ id: string; fullName: string }>>([]);
  const [instructors, setInstructors] = useState<Array<{ id: string; fullName: string }>>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; registrationNumber: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState<(typeof records)[0] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    learnerId: '',
    applicationStatus: 'LL Applied',
    llNumber: '',
    llIssueDate: '',
    testDate: '',
    testTime: '',
    assignedInstructorId: '',
    testVehicleId: '',
    result: 'Pending',
    resultRemarks: '',
    licenceNumber: '',
  });

  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    try {
      const r = await apiRequest<typeof records>('/rto');
      setRecords(r);
      if (canManage) {
        const [l, i, v] = await Promise.all([
          apiRequest<typeof learners>('/learners'),
          apiRequest<typeof instructors>('/instructors/directory'),
          apiRequest<typeof vehicles>('/vehicles'),
        ]);
        setLearners(l);
        setInstructors(i);
        setVehicles(v);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editTarget) {
        await apiRequest(`/rto/${editTarget.id}`, { method: 'PATCH', body: JSON.stringify(form) });
        toast('RTO record updated.', 'success');
        setEditTarget(null);
      } else {
        await apiRequest('/rto', { method: 'POST', body: JSON.stringify(form) });
        toast('RTO tracking record created.', 'success');
        setCreateOpen(false);
      }
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save RTO record.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="RTO Management"
        description="Manual tracking for LL applications, 30-day waiting eligibility, 6-month validity, test dates, and results. No automated government portal integration."
        actions={canManage && <Button onClick={() => setCreateOpen(true)}><Plus className="w-4 h-4" /> New RTO Record</Button>}
      />

      {records.length === 0 ? (
        <EmptyState title="No RTO records" description="RTO applications appear automatically for licence packages or can be added manually." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Learner</th>
                  <th className="py-3 px-4">LL Details</th>
                  <th className="py-3 px-4">Test Eligibility</th>
                  <th className="py-3 px-4">Test Schedule</th>
                  <th className="py-3 px-4">Status / Result</th>
                  {canManage && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.learnerName}</td>
                    <td className="py-3 px-4 text-xs font-mono">
                      <p>{r.llNumber || 'Pending'}</p>
                      <p className="text-slate-500">Exp: {formatDate(r.llExpiryDate)}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <StatusText status={r.isEligibleForTest ? 'Approved' : 'Pending'} />
                      {r.eligibleDate && <p className="text-slate-500 mt-0.5">Eligible {formatDate(r.eligibleDate)}</p>}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {r.testDate ? formatDate(r.testDate) : 'Not scheduled'}
                      {r.vehicleRegistration && <p className="font-mono text-slate-500">{r.vehicleRegistration}</p>}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={r.applicationStatus} />
                      <p className="text-xs text-slate-500">Attempt #{r.attemptNumber}</p>
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditTarget(r);
                            setForm({
                              learnerId: '',
                              applicationStatus: r.applicationStatus,
                              llNumber: r.llNumber || '',
                              llIssueDate: r.llIssueDate || '',
                              testDate: r.testDate || '',
                              testTime: '',
                              assignedInstructorId: '',
                              testVehicleId: '',
                              result: r.result,
                              resultRemarks: '',
                              licenceNumber: r.licenceNumber || '',
                            });
                          }}
                        >
                          Update
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={createOpen || editTarget !== null} onClose={() => { setCreateOpen(false); setEditTarget(null); }} title={editTarget ? `Update RTO: ${editTarget.learnerName}` : 'New RTO Application'}>
        <form onSubmit={handleSave} className="space-y-4">
          {!editTarget && (
            <Select label="Learner" required value={form.learnerId} onChange={(e) => setForm({ ...form, learnerId: e.target.value })}>
              <option value="">Select learner...</option>
              {learners.map((l) => <option key={l.id} value={l.id}>{l.fullName}</option>)}
            </Select>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Application Status" value={form.applicationStatus} onChange={(e) => setForm({ ...form, applicationStatus: e.target.value })}>
              {['Not Started', 'LL Applied', 'LL Issued', 'Test Scheduled', 'Passed', 'Failed'].map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Input label="LL Number" value={form.llNumber} onChange={(e) => setForm({ ...form, llNumber: e.target.value })} />
            <Input label="LL Issue Date" type="date" value={form.llIssueDate} onChange={(e) => setForm({ ...form, llIssueDate: e.target.value })} />
            <Input label="RTO Test Date" type="date" value={form.testDate} onChange={(e) => setForm({ ...form, testDate: e.target.value })} />
            <Select label="Assigned Instructor" value={form.assignedInstructorId} onChange={(e) => setForm({ ...form, assignedInstructorId: e.target.value })}>
              <option value="">Unassigned</option>
              {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName}</option>)}
            </Select>
            <Select label="Test Vehicle" value={form.testVehicleId} onChange={(e) => setForm({ ...form, testVehicleId: e.target.value })}>
              <option value="">Unassigned</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
            </Select>
            <Select label="Test Result" value={form.result} onChange={(e) => setForm({ ...form, result: e.target.value })}>
              <option value="Pending">Pending</option>
              <option value="Pass">Pass</option>
              <option value="Fail">Fail</option>
            </Select>
            <Input label="Permanent Licence No. (if passed)" value={form.licenceNumber} onChange={(e) => setForm({ ...form, licenceNumber: e.target.value })} />
          </div>
          <Textarea label="Remarks" value={form.resultRemarks} onChange={(e) => setForm({ ...form, resultRemarks: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => { setCreateOpen(false); setEditTarget(null); }}>Cancel</Button>
            <Button type="submit">Save RTO Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
