import type { StringKey } from './strings'
import type { NotificationKind } from './types'

/** Everything that can announce itself: account notices and new chat messages. */
export type NoticeKind = NotificationKind | 'message'

export const NOTICE_TEXT: Record<NoticeKind, StringKey> = {
  request_received: 'notif.requestReceived',
  request_updated: 'notif.requestUpdated',
  review_received: 'notif.reviewReceived',
  message: 'notif.newMessage',
}
