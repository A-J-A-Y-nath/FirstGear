import React, { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { MANUAL_META, MANUAL_SECTIONS } from '../../../shared/manualContent';
import { Button, Card, PageHeader, useToast } from '../../components/ui/Primitives';

export function UserManualPage() {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [downloading, setDownloading] = useState(false);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MANUAL_SECTIONS.filter((sec) => {
      const matchesRole =
        roleFilter === 'All' ||
        sec.roles.some((r) => r.toLowerCase().includes(roleFilter.toLowerCase()) || r === 'All Roles');
      if (!matchesRole) return false;
      if (!q) return true;
      const haystack = [
        sec.title,
        sec.summary,
        sec.route || '',
        ...(sec.paragraphs || []),
        ...(sec.steps || []),
        ...(sec.bullets || []),
        ...(sec.table ? sec.table.rows.flat() : []),
        sec.callout ? `${sec.callout.title} ${sec.callout.body}` : '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, roleFilter]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const res = await fetch('/api/v1/manual/pdf');
      if (!res.ok) throw new Error('Unable to generate PDF manual.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'FirstGear_User_Manual.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('User manual PDF downloaded.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'PDF download failed.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="User Manual"
        description={`${MANUAL_META.documentTitle} · Version ${MANUAL_META.version} (${MANUAL_META.updatedDate})`}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Page
            </Button>
            <Button onClick={() => void handleDownloadPdf()} disabled={downloading}>
              <Download className="w-4 h-4" /> {downloading ? 'Preparing PDF...' : 'Download PDF'}
            </Button>
          </div>
        }
      />

      {/* Search & Role Filter */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 no-print">
        <div className="md:col-span-3 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workflows, buttons, rules, or troubleshooting..."
            className="w-full h-10 pl-10 pr-4 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter manual by role"
          className="h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
        >
          <option value="All">All Roles</option>
          <option value="Owner">Owner / Super Admin</option>
          <option value="Staff">Office Staff</option>
          <option value="Instructor">Instructor</option>
          <option value="Learner">Learner / Parent</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Sticky Table of Contents */}
        <Card className="p-4 lg:sticky lg:top-20 no-print">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
            Contents
          </p>
          <nav className="space-y-1">
            {filteredSections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="flex items-baseline gap-2 px-2 py-1.5 rounded-md text-xs text-slate-600 hover:text-blue-800 hover:bg-blue-50 transition-colors"
              >
                <span className="font-mono text-slate-400 shrink-0">{sec.number.padStart(2, '0')}</span>
                <span className="leading-snug">{sec.title}</span>
              </a>
            ))}
          </nav>
        </Card>

        {/* Manual Content */}
        <div className="lg:col-span-3 space-y-6">
          {filteredSections.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm font-semibold text-slate-900">No matching sections</p>
              <p className="text-xs text-slate-500 mt-1">Try a different keyword or switch the role filter back to All Roles.</p>
            </Card>
          ) : (
            filteredSections.map((sec) => (
              <Card key={sec.id} className="p-6 scroll-mt-24">
                <div id={sec.id} className="space-y-4">
                  <div className="border-b border-slate-200 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-blue-700">
                        Section {sec.number}
                      </span>
                      <span className="text-slate-500">
                        {sec.roles.join(' · ')}
                        {sec.route ? (
                          <>
                            {' · '}
                            <span className="font-mono text-slate-600">{sec.route}</span>
                          </>
                        ) : null}
                      </span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 mt-1">{sec.title}</h2>
                    <p className="text-sm text-slate-600 mt-1">{sec.summary}</p>
                  </div>

                  {sec.paragraphs?.map((p, i) => (
                    <p key={i} className="text-sm text-slate-700 leading-relaxed">
                      {p}
                    </p>
                  ))}

                  {sec.steps && sec.steps.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Step-by-Step Procedure
                      </h3>
                      <ol className="space-y-2 text-sm text-slate-700">
                        {sec.steps.map((step, idx) => (
                          <li key={idx} className="flex gap-3">
                            <span className="font-mono font-semibold text-blue-700 shrink-0 w-5">
                              {idx + 1}.
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                      {sec.bullets.map((b, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {b}
                        </li>
                      ))}
                    </ul>
                  )}

                  {sec.table && (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs sm:text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-600">
                          <tr>
                            {sec.table.headers.map((h) => (
                              <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sec.table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`py-2.5 px-3 align-top ${
                                    cIdx === 0 ? 'font-medium text-slate-900' : 'text-slate-700'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {sec.callout && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm">
                      <p className="font-semibold text-blue-900 text-xs uppercase tracking-wide">
                        {sec.callout.title}
                      </p>
                      <p className="text-slate-700 mt-1 leading-relaxed">{sec.callout.body}</p>
                    </div>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
