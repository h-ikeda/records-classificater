import type { FirestoreDataConverter, Timestamp } from "firebase/firestore";
import type { TripFields } from './Trip';

/**
 * 走行記録の編集履歴（vehicles/{vid}/trips/{tid}/revisions/{番号}）。
 *
 * ドキュメント ID は編集後の記録の revision（"1", "2", …）。追加しかできず、
 * 中身は編集前後の記録と一致していることをルールが確かめる。
 */
export interface TripRevision {
  before: TripFields,
  after: TripFields,
  /** 編集した利用者の uid */
  editedBy: string,
  /** 編集した日時（サーバー時刻） */
  editedAt: Timestamp,
  /** 編集の理由（空でもよい。最大 200 文字） */
  reason: string,
}

export interface TripRevisionIdentified extends TripRevision {
  /** 編集の番号（1 から始まる） */
  revision: number,
}

function pickFields({ odo, class: cls, timestamp }: TripFields): TripFields {
  return { odo, class: cls, timestamp };
}

export const tripRevisionConverter: FirestoreDataConverter<TripRevision> = {
  toFirestore(revision: TripRevision) {
    return revision;
  },
  fromFirestore(snapshot, options): TripRevision {
    // サーバー時刻は書き込みの確定前は null で届く。見積もり値で埋める
    const { before, after, editedBy, editedAt, reason } = snapshot.data({ ...options, serverTimestamps: 'estimate' });
    return { before: pickFields(before), after: pickFields(after), editedBy, editedAt, reason };
  },
};
