import {
  getDocs,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { channelCollection, channelDoc } from '../firestore/channel';
import type { Trip, TripFields } from '../firestore/definitions/Trip';
import { tripRevisionConverter, type TripRevisionIdentified } from '../firestore/definitions/TripRevision';
import type { TripIdentified } from './aggregate';

// 走行記録の編集と、その履歴の読み取り。
//
// 改竄を防ぐため、記録の書き換えは必ず編集履歴の追加と同じバッチで行う
// （ルールが片方だけの書き込みを拒否する）。履歴は追加しかできないので、
// 一度残った履歴は誰にも消せない。

/** 編集履歴の理由に書ける最大の文字数（ルールと合わせる）。 */
export const MAX_REASON_LENGTH = 200;

function revisionsCollection(db: Firestore, vehicleId: string, tripId: string) {
  return channelCollection(db, 'vehicles', vehicleId, 'trips', tripId, 'revisions');
}

function pickFields({ odo, class: cls, timestamp }: TripFields): TripFields {
  return { odo, class: cls, timestamp };
}

/**
 * 記録を書き換え、編集履歴を 1 件残す。
 *
 * current は手元にある「いまの記録」。履歴の before にそのまま写すので、
 * サーバーの記録と食い違っていれば（ほかの端末で先に編集された、など）
 * ルールに拒否される。書き換えの衝突はそれで防げる。
 *
 * サーバーで確定するまで待つ（オフラインでは解決しない）。編集は改竄防止の
 * ために履歴と組で確定させたいので、確定を確かめてから閉じる。
 *
 * 戻り値は編集後の記録（store へ取り込む用）。
 */
export async function editTrip(db: Firestore, {
  vehicleId,
  current,
  changes,
  reason,
  editedBy,
}: {
  vehicleId: string,
  current: TripIdentified,
  changes: TripFields,
  reason: string,
  editedBy: string,
}): Promise<TripIdentified> {
  const revision = (current.revision ?? 0) + 1;
  const after = pickFields(changes);
  const batch = writeBatch(db);
  batch.update(channelDoc(db, 'vehicles', vehicleId, 'trips', current.id), { ...after, revision });
  batch.set(channelDoc(db, 'vehicles', vehicleId, 'trips', current.id, 'revisions', String(revision)), {
    before: pickFields(current),
    after,
    editedBy,
    editedAt: serverTimestamp(),
    reason,
  });
  await batch.commit();
  const edited: Trip = { ...after, revision };
  return { ...edited, id: current.id };
}

/** 記録の編集履歴を、古い順に返す。 */
export async function fetchRevisions(db: Firestore, vehicleId: string, tripId: string): Promise<TripRevisionIdentified[]> {
  // ドキュメント ID（＝番号）は文字列なので、並べ替えは数値に直して手元で行う
  // （Firestore に任せると "10" が "2" より先に来る）
  const snapshot = await getDocs(revisionsCollection(db, vehicleId, tripId).withConverter(tripRevisionConverter));
  return snapshot.docs
    .map((doc) => ({ ...doc.data(), revision: Number(doc.id) }))
    .sort((a, b) => a.revision - b.revision);
}
