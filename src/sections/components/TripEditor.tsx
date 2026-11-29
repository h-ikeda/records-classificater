import type { Timestamp } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import NewTrip from './NewTrip';
import Loader from '../../components/Loader';
import type { TripFields } from '../../firestore/definitions/Trip';
import type { TripRevisionIdentified } from '../../firestore/definitions/TripRevision';
import type { TripIdentified } from '../../trips/aggregate';
import { MAX_REASON_LENGTH } from '../../trips/revisions';

// 走行記録の編集画面。上に編集フォーム、下に編集履歴を出す。
//
// 履歴は開いたときだけ読む（一覧を表示するだけでは 1 件も読まない）。
// 未編集の記録には履歴が無いので、読みにも行かない。

type HistoryState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded', revisions: TripRevisionIdentified[] };

export default function TripEditor({
  trip,
  classOptions,
  currentUid,
  onSubmit,
  onCancel,
  loadRevisions,
  formatDate,
  formatNumber,
}: {
  trip: TripIdentified,
  classOptions: string[],
  currentUid: string,
  onSubmit: (fields: TripFields, reason: string) => Promise<string | null>,
  onCancel: () => void,
  loadRevisions: () => Promise<TripRevisionIdentified[]>,
  formatDate: (timestamp: Timestamp) => string,
  formatNumber: (value: number) => string,
}) {
  const edited = (trip.revision ?? 0) > 0;
  const [history, setHistory] = useState<HistoryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!edited) return;
    let cancelled = false;
    setHistory({ status: 'loading' });
    loadRevisions().then(
      (revisions) => { if (!cancelled) setHistory({ status: 'loaded', revisions }); },
      () => { if (!cancelled) setHistory({ status: 'failed' }); },
    );
    return () => { cancelled = true; };
  }, [edited, attempt]);

  // 変わった項目だけを「前 → 後」で並べる
  function changes(before: TripFields, after: TripFields) {
    const rows: { label: string, before: string, after: string }[] = [];
    if (before.odo !== after.odo) rows.push({ label: 'ODO', before: `${formatNumber(before.odo)} km`, after: `${formatNumber(after.odo)} km` });
    if (before.class !== after.class) rows.push({ label: '分類', before: before.class, after: after.class });
    if (!before.timestamp.isEqual(after.timestamp)) rows.push({ label: '日時', before: formatDate(before.timestamp), after: formatDate(after.timestamp) });
    return rows;
  }

  return (
    <>
      <NewTrip
        initial={trip}
        classOptions={classOptions}
        onSubmit={onSubmit}
        onCancel={onCancel}
        maxReasonLength={MAX_REASON_LENGTH}
      />

      <section className="mt-4 border-t border-gray-200 pt-3">
        <h4 className="text-sm font-bold text-gray-700">編集履歴</h4>
        {!edited ? (
          <p className="mt-1 text-sm text-gray-400">この記録は編集されていません。</p>
        ) : history.status === 'loading' ? (
          <Loader className="text-lime-500 text-xl py-2" />
        ) : history.status === 'failed' ? (
          <p className="mt-1 text-sm text-red-600" role="alert">
            編集履歴を読み込めませんでした
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-2 underline font-medium">再試行</button>
          </p>
        ) : (
          <ol className="mt-2 space-y-2">
            {[...history.revisions].reverse().map(({ revision, before, after, editedAt, editedBy, reason }) => (
              <li key={revision} className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                  <span className="tabular-nums">{formatDate(editedAt)}</span>
                  <span>{editedBy === currentUid ? 'あなた' : `他の利用者（${editedBy.slice(0, 6)}…）`}</span>
                </div>
                <dl className="mt-1 space-y-0.5">
                  {changes(before, after).map(({ label, before: b, after: a }) => (
                    <div key={label} className="flex flex-wrap gap-x-2">
                      <dt className="text-gray-500 w-10 shrink-0">{label}</dt>
                      <dd className="tabular-nums">
                        <span className="text-gray-400 line-through">{b}</span>
                        <span className="mx-1 text-gray-400">→</span>
                        <span className="font-medium text-gray-800">{a}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
                {reason && <p className="mt-1 text-gray-600">理由: {reason}</p>}
              </li>
            ))}
          </ol>
        )}
        {edited && history.status === 'loaded' && history.revisions.length > 0 && (
          <p className="mt-2 text-xs text-gray-400">
            最初の記録: {formatNumber(history.revisions[0].before.odo)} km / {history.revisions[0].before.class} / {formatDate(history.revisions[0].before.timestamp)}
          </p>
        )}
      </section>
    </>
  );
}
