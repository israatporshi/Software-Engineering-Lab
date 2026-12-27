const severityStyles = {
  LOW: 'bg-emerald-50 text-emerald-800',
  MEDIUM: 'bg-sky-50 text-sky-800',
  HIGH: 'bg-amber-100 text-amber-900',
  CRITICAL: 'bg-red-100 text-red-800',
}

export default function ComplaintAnalysis({ analysis, corrected = false }) {
  const percent = Math.round(analysis.confidence * 100)
  const review = analysis.needsHumanReview || corrected

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-surface" aria-label="AI analysis">
      <div className="bg-deep p-5 text-white">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-accent">AI analysis</h3>
          {review && (
            <span className="text-xs font-bold rounded-full bg-amber-100 px-3 py-1 text-amber-950">
              Human review
            </span>
          )}
        </div>
        <p className="mt-4 text-sm text-white/75">Recommended department</p>
        <p className="text-xl font-bold mt-1">{analysis.departmentName || 'Needs more information'}</p>
        <div className="flex items-center justify-between mt-4 mb-1 text-sm">
          <span>Routing confidence</span>
          <strong>{percent}%</strong>
        </div>
        <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
          <div className="h-full bg-accent rounded-full" style={{ width: percent + '%' }} />
        </div>
      </div>
      <div className="p-5">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs font-semibold text-muted">Category</dt>
            <dd className="mt-1 font-bold" lang="bn">
              {analysis.categoryLabel}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Severity</dt>
            <dd
              className={`mt-1 w-fit rounded-md px-2 py-1 text-xs font-bold ${severityStyles[analysis.severity]}`}
            >
              {analysis.severity}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Location</dt>
            <dd className="mt-1 font-semibold break-words">{analysis.locationAddress || 'Not specified'}</dd>
          </div>
          {analysis.duration && (
            <div>
              <dt className="text-xs font-semibold text-muted">Duration</dt>
              <dd className="mt-1 font-semibold">{analysis.duration}</dd>
            </div>
          )}
        </dl>
        <div className="border-t border-line mt-4 pt-4 break-words" lang="bn">
          <p className="font-bold text-primary">{analysis.intent}</p>
          <p className="mt-1">{analysis.normalizedText}</p>
          <p className="text-muted text-sm mt-2">
            {corrected ? 'ক্যাটাগরি বদলানোর কারণে অভিযোগটি যাচাই করা হবে।' : analysis.reason}
          </p>
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-primary">Department sources</summary>
          {analysis.retrieval.map((source) => (
            <div className="mt-3" key={source.department}>
              <p className="font-semibold">{source.department}</p>
              <p lang="bn" className="text-muted">
                {source.evidence}
              </p>
            </div>
          ))}
        </details>
      </div>
    </section>
  )
}
