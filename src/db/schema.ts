import { sql } from 'drizzle-orm'
import {
  bigint, boolean, date, index, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import type { Chapter, FileKind, Genre, Mark, RequestKind, ShopKind } from '#/lib/types.ts'

/* Dates are plain days (YYYY-MM-DD). Timestamps of our own tables are strings, so a row survives a trip through JSON (see undo). */
const at = (name: string) => timestamp(name, { withTimezone: true, mode: 'string' })

/** Someone you lend to. Linked to a sign-in by email. Removed people stay for your history. */
export const person = pgTable('person', {
  id: serial().primaryKey(),
  name: text().notNull(),
  /** always lower case; empty once a removed person has been forgotten */
  email: text().notNull(),
  color: text().notNull(),
  quiet: boolean().notNull().default(false),
  /** may ask to borrow a paper book, and sees them all also when they are not open to everyone */
  paper: boolean().notNull().default(false),
  /** may open every ebook, or every audiobook, that is not hidden and may be shared */
  ebook: boolean().notNull().default(false),
  audio: boolean().notNull().default(false),
  inviteToken: uuid('invite_token').notNull().defaultRandom().unique(),
  joinedAt: at('joined_at'),
  removedAt: at('removed_at'),
}, (t) => [uniqueIndex('person_email').on(t.email).where(sql`${t.removedAt} is null`)])

export const book = pgTable('book', {
  id: serial().primaryKey(),
  title: text().notNull(),
  author: text().notNull(),
  genre: text().$type<Genre>().notNull(),
  pages: integer(),
  isbn: text(),
  about: text().notNull().default(''),
  /** empty when it stands alone */
  series: text().notNull().default(''),
  /** 1 is the first; 1.5 comes in between */
  part: real(),
  /** cents */
  price: integer(),
  shopKind: text('shop_kind').$type<ShopKind>().notNull().default('online'),
  shop: text().notNull().default(''),
  boughtOn: date('bought_on').notNull(),
  mark: text().$type<Mark>().notNull().default('unread'),
  hidden: boolean().notNull().default(false),
  /** false when it exists only as an ebook or audiobook */
  paper: boolean().notNull().default(true),
  /** how many of the paper book there are */
  copies: integer().notNull().default(1),
  /** picks the drawn cover; the id decides when empty */
  skin: integer(),
  /** where the picture of the real cover is kept; the drawn one shows when empty */
  cover: text(),
})

/** A few lines about an author. The books only hold the name. */
export const author = pgTable('author', {
  id: serial().primaryKey(),
  /** the name as `bare` writes it */
  key: text().notNull().unique(),
  /** empty when nothing was found */
  bio: text().notNull().default(''),
  /** the page it comes from; empty when the owner wrote it */
  source: text().notNull().default(''),
  /** where the owner's photo of them is kept */
  photo: text(),
})

/** The same about a series. */
export const series = pgTable('series', {
  id: serial().primaryKey(),
  key: text().notNull().unique(),
  bio: text().notNull().default(''),
  source: text().notNull().default(''),
})

export const file = pgTable('file', {
  id: serial().primaryKey(),
  bookId: integer('book_id').notNull().references(() => book.id, { onDelete: 'cascade' }),
  kind: text().$type<FileKind>().notNull(),
  key: text().notNull(),
  name: text().notNull(),
  mime: text().notNull(),
  size: bigint({ mode: 'number' }).notNull(),
  seconds: integer(),
  chapters: jsonb().$type<Chapter[]>().notNull().default([]),
  lang: text().notNull().default('English'),
  narrator: text().notNull().default(''),
  /** open to everyone */
  open: boolean().notNull().default(false),
  /** the owner said they may share it */
  rightsOk: boolean('rights_ok').notNull().default(false),
  addedAt: at('added_at').notNull().defaultNow(),
}, (t) => [unique('file_book_kind').on(t.bookId, t.kind)])

export const access = pgTable('access', {
  id: serial().primaryKey(),
  fileId: integer('file_id').notNull().references(() => file.id, { onDelete: 'cascade' }),
  personId: integer('person_id').notNull().references(() => person.id, { onDelete: 'cascade' }),
}, (t) => [unique('access_once').on(t.fileId, t.personId)])

export const loan = pgTable('loan', {
  id: serial().primaryKey(),
  bookId: integer('book_id').notNull().references(() => book.id, { onDelete: 'cascade' }),
  personId: integer('person_id').notNull().references(() => person.id, { onDelete: 'cascade' }),
  outOn: date('out_on').notNull(),
  dueOn: date('due_on').notNull(),
  backOn: date('back_on'),
}, (t) => [uniqueIndex('loan_one_open').on(t.bookId).where(sql`${t.backOn} is null`), index('loan_person').on(t.personId)])

/** Everything someone is waiting for: a book, a file, more time, or to be let in. */
export const request = pgTable('request', {
  id: serial().primaryKey(),
  kind: text().$type<RequestKind>().notNull(),
  personId: integer('person_id').references(() => person.id, { onDelete: 'cascade' }),
  bookId: integer('book_id').references(() => book.id, { onDelete: 'cascade' }),
  /** late: the new date */
  until: date(),
  note: text().notNull().default(''),
  /** join: who, and what they came for */
  name: text().notNull().default(''),
  email: text().notNull().default(''),
  want: text().$type<'book' | 'wait' | FileKind>(),
  /** wait: already told that the book is back */
  toldAt: at('told_at'),
  createdAt: at('created_at').notNull().defaultNow(),
}, (t) => [
  unique('request_once').on(t.personId, t.bookId, t.kind),
  uniqueIndex('request_join_once').on(t.email).where(sql`${t.kind} = 'join'`),
])

/** Emails are written here together with the change they are about, and leave a little later, so Undo can still stop them. */
export const outbox = pgTable('outbox', {
  id: serial().primaryKey(),
  to: text().notNull(),
  subject: text().notNull(),
  html: text().notNull(),
  text: text().notNull(),
  /** stops the same reminder from being written twice */
  once: text().unique(),
  /** tells Resend that a second try is the same email */
  key: uuid().notNull().defaultRandom(),
  sendAt: at('send_at').notNull(),
  sentAt: at('sent_at'),
  tries: integer().notNull().default(0),
})

export const undo = pgTable('undo', {
  id: uuid().primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  steps: jsonb().notNull(),
  expiresAt: at('expires_at').notNull(),
})

/** Stored files that no book points to: uploads not saved yet, and files that were removed. Deleted when their time comes. */
export const loose = pgTable('loose', {
  id: serial().primaryKey(),
  key: text().notNull().unique(),
  deleteAt: at('delete_at').notNull(),
})

/** One row. */
export const setting = pgTable('setting', {
  id: integer().primaryKey().default(1),
  budget: integer().notNull().default(100),
  publicOn: boolean('public_on').notNull().default(true),
  /** everyone sees the paper books; asking to borrow stays for the people chosen */
  paperOn: boolean('paper_on').notNull().default(false),
})

/* Better Auth */
export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date()),
})

export const session = pgTable('session', {
  id: text().primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text().notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date()),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (t) => [index('session_user').on(t.userId)])

export const account = pgTable('account', {
  id: text().primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text(),
  password: text(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [index('account_user').on(t.userId)])

export const verification = pgTable('verification', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [index('verification_identifier').on(t.identifier)])

/** Sign-in codes sent in the last hour, so nobody can ask for them without end. */
export const code = pgTable('code', {
  id: serial().primaryKey(),
  email: text().notNull(),
  sentAt: at('sent_at').notNull().defaultNow(),
}, (t) => [index('code_email').on(t.email)])

/** Where someone stopped: 0 to 1 in an ebook, seconds in an audiobook. */
export const place = pgTable('place', {
  /** only for Undo */
  id: serial().notNull().unique(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  fileId: integer('file_id').notNull().references(() => file.id, { onDelete: 'cascade' }),
  at: real().notNull(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.fileId] })])
