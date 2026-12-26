import { expect, test } from 'vitest'
import { soundsLike } from '#/lib/sound.ts'

test('a Bangla name is found by its English spelling', () => {
  for (const [asked, name] of [
    ['himu', 'হিমু'], ['poddoja', 'পদ্মজা'], ['padmaja', 'পদ্মজা'], ['ami podmoja', 'আমি পদ্মজা'], ['saimum', 'সাইমুম সিরিজ'], ['Saimum series', 'সাইমুম সিরিজ'],
    ['moyurakkhi', 'ময়ূরাক্ষী'], ['mayurakshi', 'ময়ূরাক্ষী'], ['humayun ahmed', 'হুমায়ূন আহমেদ'], ['abul asad', 'আবুল আসাদ'], ['dorjar opashe', 'দরজার ওপাশে'], ['biye', 'আজ হিমুর বিয়ে'], ['jochna', 'হিমুর নীল জোছনা'], ['ebong himu', 'এবং হিমু'], ['kolkata', 'কলকাতা ছিনতাই'], ['nondito', 'নন্দিত নরকে'], ['himu 3', 'হিমু ৩'],
    ['satyajit ray', 'সত্যজিৎ রায়'], ['bandyopadhyay', 'বন্দ্যোপাধ্যায়'], ['aranyak', 'আরণ্যক'], ['gangopadhyay', 'গঙ্গোপাধ্যায়'], ['shopno', 'স্বপ্ন'], ['swapno', 'স্বপ্ন'], ['shadhinota', 'স্বাধীনতা'], ['ditiyo', 'দ্বিতীয়'],
    ['chander pahar', 'চাঁদের পাহাড়'], ['chad', 'চাঁদ'], ['pother panchali', 'পথের পাঁচালী'], ['sarat chandra', 'শরৎচন্দ্র'], ['misir ali o onnanno', 'মিসির আলি ও অন্যান্য'], ['jochna o jononir golpo', 'জোছনা ও জননীর গল্প'],
  ])
    expect(soundsLike(name, asked), asked).toBe(true)
})
test('other words are not found, nor by one sound', () => {
  for (const [asked, name] of [['himu', 'পদ্মজা'], ['rowling', 'হুমায়ূন আহমেদ'], ['a', 'আমি'], ['h', 'হিমু'], ['', 'হিমু'], ['himu rowling', 'হিমু'], ['হিমু x', 'হিমু'], ['himu', 'Himu']]) expect(soundsLike(name, asked), asked).toBe(false)
})
