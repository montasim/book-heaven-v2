import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { Oops, takeBack } from '#/server/change.ts'
import { aboutAuthor, aboutSeries, library } from '#/server/library.ts'
import { asMember, asOwner, viewer } from '#/server/viewer.ts'
import * as work from '#/server/work.ts'
import * as I from './inputs.ts'

/* Everything the browser may call. Each one checks who is asking and what they send. */
const read = createServerFn({ method: 'GET' })
const act = createServerFn({ method: 'POST' })

export const getLibrary = read().validator(z.object({ peek: z.boolean() })).handler(async ({ data }) => library(await viewer(), data.peek))
export const getInvitation = read().validator(z.object({ token: z.string().max(64) })).handler(({ data }) =>
  z.uuid().safeParse(data.token).success ? work.invitation(data.token) : null)
export const getAuthor = read().validator(I.byName).handler(async ({ data }) => aboutAuthor(await viewer(), data.name))
export const getSeries = read().validator(I.byName).handler(async ({ data }) => aboutSeries(await viewer(), data.name))

/* the owner */
export const saveAuthor = act().validator(I.authorIn).handler(async ({ data }) => work.saveAbout((await asOwner()).user.id, 'author', data))
export const saveSeries = act().validator(I.aboutIn).handler(async ({ data }) => work.saveAbout((await asOwner()).user.id, 'series', data))
export const saveBook = act().validator(I.bookIn).handler(async ({ data }) => work.addBook((await asOwner()).user.id, data))
export const markBook = act().validator(I.markIn).handler(async ({ data }) => { await asOwner(); await work.setMark(data.id, data.mark) })
export const hideBook = act().validator(I.byId).handler(async ({ data }) => work.flipHidden((await asOwner()).user.id, data.id))
export const removeBook = act().validator(I.byId).handler(async ({ data }) => work.removeBook((await asOwner()).user.id, data.id))
export const lendBook = act().validator(I.lendIn).handler(async ({ data }) => work.lend((await asOwner()).user.id, data))
export const bookIsBack = act().validator(I.byId).handler(async ({ data }) => work.giveBack((await asOwner()).user.id, data.id))
export const invitePerson = act().validator(I.inviteIn).handler(async ({ data }) => work.invite((await asOwner()).user.id, data))
export const showPaper = act().validator(I.showPaperIn).handler(async ({ data }) => work.showPaper((await asOwner()).user.id, data))
export const removePerson = act().validator(I.byId).handler(async ({ data }) => work.removePerson((await asOwner()).user.id, data.id))
export const answerAsk = act().validator(I.answerIn).handler(async ({ data }) => work.answer((await asOwner()).user.id, data.id, data.yes))
export const saveSettings = act().validator(I.settingsIn).handler(async ({ data }) => { await asOwner(); await work.saveSettings(data) })
export const startUpload = act().validator(I.uploadIn).handler(async ({ data }) => { await asOwner(); return work.startUpload(data) })
export const startCover = act().validator(I.coverUpIn).handler(async ({ data }) => { await asOwner(); return work.startCover(data.size) })
export const saveCover = act().validator(I.coverIn).handler(async ({ data }) => work.saveCover((await asOwner()).user.id, data))
export const saveFile = act().validator(I.fileIn).handler(async ({ data }) => work.saveFile((await asOwner()).user.id, data))
export const setAccess = act().validator(I.accessIn).handler(async ({ data }) => work.setAccess((await asOwner()).user.id, data))
export const showFiles = act().validator(I.showFilesIn).handler(async ({ data }) => work.showFiles((await asOwner()).user.id, data))
export const setAllAccess = act().validator(I.allAccessIn).handler(async ({ data }) => work.setAllAccess((await asOwner()).user.id, data))
export const removeFile = act().validator(I.byId).handler(async ({ data }) => work.removeFile((await asOwner()).user.id, data.id))

/* someone who was invited */
export const askFor = act().validator(I.askIn).handler(async ({ data }) => { const m = await asMember(); return work.ask(m.user.id, m.person, data.book, data.kind) })
export const cancelAsk = act().validator(I.byId).handler(async ({ data }) => { const m = await asMember(); return work.cancelAsk(m.user.id, m.person.id, data.id) })
export const askMoreTime = act().validator(I.moreIn).handler(async ({ data }) => { const m = await asMember(); return work.askMore(m.user.id, m.person, data) })
export const setQuiet = act().validator(I.quietIn).handler(async ({ data }) => { const m = await asMember(); await work.setQuiet(m.person.id, data.quiet) })
/** From the link under a reminder: works without signing in. */
export const stopReminders = act().validator(z.object({ token: z.uuid() })).handler(({ data }) => work.quietByToken(data.token))

/* anyone who signed in */
export const enter = act().validator(I.enterIn).handler(async ({ data }) => {
  const v = await viewer()
  if (!v.user) throw new Oops('Please sign in first')
  return work.enter(v, data)
})
export const askToJoin = act().validator(I.joinIn).handler(async ({ data }) => {
  const v = await viewer()
  if (!v.user || v.role !== 'visitor') throw new Oops('Please sign in first')
  await work.join(v.user.email, data)
})
export const savePlace = act().validator(I.placeIn).handler(async ({ data }) => work.savePlace(await viewer(), data.file, data.at, data.done))
export const undo = act().validator(I.undoIn).handler(async ({ data }) => {
  const v = await viewer()
  if (!v.user) throw new Oops('Please sign in first')
  await takeBack(v.user.id, data.id)
})
/** Finds a book by its ISBN or its words. For the owner, because it asks other sites. */
export const findBooks = read().validator(z.object({ q: z.string().trim().min(2).max(200) })).handler(async ({ data }) => { await asOwner(); return (await import('#/server/lookup.ts')).lookup(data.q) })
