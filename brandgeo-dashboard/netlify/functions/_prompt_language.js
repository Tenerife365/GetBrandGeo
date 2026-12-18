/**
 * _prompt_language.js - the language a site's buyers ask in, from its national
 * domain (Constantin, 2026-12-18: local language, in the free check and in a
 * new account's first questions alike).
 *
 * Only countries with one clear main language are listed. Left out, so English:
 * endings sold as generic names (.io, .ai, .co, .me, .tv), countries where the
 * language depends on the region (.ch, .be, .lu, .ca, .cy), English-speaking
 * ones, and every .com.
 */
const BY_LANGUAGE = {
  Romanian: 'ro md', Spanish: 'es mx ar cl pe uy py bo ec ve cr gt hn ni pa sv do cu', Italian: 'it sm', French: 'fr mc',
  German: 'de at li', Portuguese: 'pt', 'Brazilian Portuguese': 'br', Dutch: 'nl', Polish: 'pl', Czech: 'cz', Slovak: 'sk',
  Hungarian: 'hu', Bulgarian: 'bg', Greek: 'gr', Croatian: 'hr', Slovenian: 'si', Serbian: 'rs', Albanian: 'al', Danish: 'dk',
  Swedish: 'se', Norwegian: 'no', Finnish: 'fi', Icelandic: 'is', Estonian: 'ee', Latvian: 'lv', Lithuanian: 'lt',
  Ukrainian: 'ua', Russian: 'ru', Turkish: 'tr', Hebrew: 'il', Arabic: 'sa eg ae kw qa om bh jo',
  Japanese: 'jp', Korean: 'kr', 'Simplified Chinese': 'cn', 'Traditional Chinese': 'tw', Vietnamese: 'vn', Thai: 'th', Indonesian: 'id',
}
const BY_TLD = new Map(Object.entries(BY_LANGUAGE).flatMap(([lang, tlds]) => tlds.split(' ').map((t) => [t, lang])))

/** languageOf('firma.ro') -> 'Romanian'; null means English. */
function languageOf(domain) {
  return BY_TLD.get(String(domain || '').toLowerCase().replace(/\.$/, '').split('.').pop()) || null
}

module.exports = { languageOf }
