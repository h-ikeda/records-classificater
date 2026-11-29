import type { FirestoreDataConverter, Timestamp } from "firebase/firestore";

/** 走行記録の中身（編集の対象になる項目）。 */
export interface TripFields {
  odo: number,
  class: string,
  timestamp: Timestamp
}

export interface Trip extends TripFields {
  /**
   * 編集された回数。未編集の記録には無い（0 として扱う）。
   *
   * 編集のたびに 1 つずつ増え、同じ番号の編集履歴
   * （vehicles/{vid}/trips/{tid}/revisions/{revision}）と必ず組になる。
   * ルールがそれ以外の書き換えを拒否する。
   */
  revision?: number,
}

export const tripConverter: FirestoreDataConverter<Trip> = {
  toFirestore(trip: Trip) {
    // 新しく作る記録には中身の 3 項目だけを書く。revision は編集でしか付かない
    // （ルールも、作成時に余計な項目があれば拒否する）
    const { odo, class: cls, timestamp } = trip;
    return { odo, class: cls, timestamp };
  },
  fromFirestore(snapshot, options): Trip {
    const { odo, class: cls, timestamp, revision } = snapshot.data(options);
    return typeof revision === 'number'
      ? { odo, class: cls, timestamp, revision }
      : { odo, class: cls, timestamp };
  },
};
