import { Timestamp } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';

function toLocalInputValue(d) {
  const p = (n, len = 2) => String(n).padStart(len, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// 記録の追加と編集で共用するフォーム。
//
// initial を渡すと編集になる。入力欄はその記録の値で埋まり、編集の理由を
// 尋ねる欄が増える（理由は編集履歴に残る）。onSubmit は (記録, 理由) で呼ばれる。
/**
 * @param {{
 *   minOdo?: number,
 *   classOptions?: string[],
 *   onSubmit: (trip: import('../../firestore/definitions/Trip').TripFields, reason: string) => Promise<string | null>,
 *   onCancel: () => void,
 *   initial?: import('../../firestore/definitions/Trip').TripFields | null,
 *   maxReasonLength?: number,
 * }} props
 */
export default function NewTrip({
  minOdo = 0,
  classOptions = [],
  onSubmit,
  onCancel,
  initial = null,
  maxReasonLength = 200,
}) {
  const editing = !!initial;
  const odoInput = useRef(null);
  const [newODO, setNewODO] = useState(initial ? initial.odo : (minOdo > 0 ? minOdo : 0));
  const [newClass, setNewClass] = useState(initial ? initial.class : classOptions[0]);
  // 既定値は現在時刻（編集なら記録の日時）。必要に応じて入力欄で調整する。
  const [dateTimeLocal, setDateTimeLocal] = useState(() => toLocalInputValue(initial ? initial.timestamp.toDate() : new Date()));
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  // 送信中は二重送信を防ぐ。onSubmit は前後の記録を問い合わせることがあり、
  // 即座には返らない
  const [submitting, setSubmitting] = useState(false);

  // 編集では、車両の分類から外された分類のままでも残せるようにする
  // （ルールも、分類を変えない編集なら通す）
  const shownClasses = editing && !classOptions.includes(initial.class)
    ? [...classOptions, initial.class]
    : classOptions;

  useEffect(() => {
    if (editing) return;
    setNewClass((prev) => (classOptions.includes(prev) ? prev : classOptions[0]));
  }, [classOptions, editing]);

  useEffect(() => {
    setNewODO((odo) => (odo < minOdo ? minOdo : odo));
  }, [minOdo]);

  useEffect(() => {
    odoInput.current?.focus();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    const date = new Date(dateTimeLocal);
    if (isNaN(date.getTime())) {
      setError('記録日時が正しくありません');
      return;
    }
    if (!newClass) {
      setError('分類を選択してください');
      return;
    }
    if (typeof newODO !== 'number' || isNaN(newODO)) {
      setError('総走行距離 (ODO) を入力してください');
      return;
    }
    if (newODO < minOdo) {
      setError(`総走行距離 (ODO) は ${minOdo} km 以上で入力してください`);
      return;
    }
    const timestamp = Timestamp.fromDate(date);
    if (editing) {
      // datetime-local は秒までしか持たないので、ミリ秒以下は元の値と比べない
      const sameTime = Math.floor(initial.timestamp.toMillis() / 1000) === Math.floor(timestamp.toMillis() / 1000);
      if (sameTime && newODO === initial.odo && newClass === initial.class) {
        setError('変更がありません');
        return;
      }
      if (reason.length > maxReasonLength) {
        setError(`編集の理由は ${maxReasonLength} 文字以内で入力してください`);
        return;
      }
    }
    // onSubmit は却下時に理由（文字列）を返す。成功時は null。
    setSubmitting(true);
    try {
      const rejection = await onSubmit({
        // 日時を変えていなければ元の値のまま（秒未満を落とさない）
        timestamp: editing && Math.floor(initial.timestamp.toMillis() / 1000) === Math.floor(timestamp.toMillis() / 1000)
          ? initial.timestamp
          : timestamp,
        odo: newODO,
        class: newClass,
      }, reason.trim());
      if (rejection) setError(rejection);
    } catch {
      setError(editing
        ? '保存できませんでした。通信状況を確認して、もう一度お試しください'
        : '記録できませんでした。通信状況を確認して、もう一度お試しください');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-2" onSubmit={handleSubmit}>
      <h3 className="text-base font-bold text-center">{editing ? '走行記録を編集' : '走行記録を追加'}</h3>

      {/* ODO */}
      <label className="block">
        <span className="text-xs font-medium text-gray-600">総走行距離 (ODO)</span>
        <div className="flex items-baseline gap-2">
          <input
            ref={odoInput}
            value={Number.isNaN(newODO) ? '' : newODO}
            onChange={(e) => setNewODO(e.target.valueAsNumber)}
            type="number"
            inputMode="decimal"
            step="any"
            min={minOdo}
            className="w-full text-2xl font-bold tabular-nums border-b-2 border-lime-500 bg-transparent focus:outline-none"
          />
          <span className="text-base text-gray-500">km</span>
        </div>
        {minOdo > 0 && <p className="text-xs text-gray-400">前回の記録: {minOdo} km</p>}
      </label>

      {/* 分類 */}
      <div>
        <span className="text-xs font-medium text-gray-600">分類</span>
        <div className="flex flex-wrap gap-2 mt-1">
          {shownClasses.map((classOption) => (
            <button
              key={classOption}
              type="button"
              onClick={() => setNewClass(classOption)}
              className={`${newClass === classOption
                ? 'bg-lime-500 text-white border-lime-500'
                : 'bg-white text-gray-700 border-gray-300'} px-4 py-1.5 rounded-full text-base font-medium border-2 transition-colors active:scale-95`}
            >
              {classOption}
            </button>
          ))}
        </div>
      </div>

      {/* 記録日時 */}
      <label className="block">
        <span className="text-xs font-medium text-gray-600">記録日時</span>
        <input
          value={dateTimeLocal}
          onChange={(e) => setDateTimeLocal(e.target.value)}
          type="datetime-local"
          step="1"
          className="w-full text-base border rounded-lg px-3 py-2 mt-1 border-gray-300 focus:outline-none focus:border-lime-500"
        />
      </label>

      {/* 編集の理由（編集履歴に残る） */}
      {editing && (
        <label className="block">
          <span className="text-xs font-medium text-gray-600">編集の理由（任意・履歴に残ります）</span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            type="text"
            maxLength={maxReasonLength}
            placeholder="例: ODO の入力ミス"
            className="w-full text-base border rounded-lg px-3 py-2 mt-1 border-gray-300 focus:outline-none focus:border-lime-500"
          />
        </label>
      )}

      {/* エラー表示 */}
      {error && <p className="text-sm text-red-600 text-center" role="alert">{error}</p>}

      {/* 操作 */}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 border-2 border-gray-300 text-gray-600 rounded-xl py-2.5 font-medium active:bg-gray-100"
        >
          キャンセル
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 bg-lime-500 text-white rounded-xl py-2.5 font-bold shadow active:bg-lime-600 disabled:opacity-60"
        >
          {editing ? (submitting ? '保存中…' : '保存する') : (submitting ? '記録中…' : '記録する')}
        </button>
      </div>
    </form>
  );
}
