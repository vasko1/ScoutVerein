const localeCodes=Object.keys(LOCALES);
function currentLocale(){
  const stored=localStorage.getItem('cuppilot.locale');
  return localeCodes.includes(stored)?stored:localeCodes.includes(user?.locale)?user.locale:
    localeCodes.includes(navigator.language?.split('-')[0].toLowerCase())?navigator.language.split('-')[0].toLowerCase():'de';
}
function tr(key,fallback=''){
  const locale=currentLocale();
  return LOCALES[locale]?.translations?.[key]??LOCALES.de?.translations?.[key]??fallback;
}
function localeOptions(selected=currentLocale()){
  return localeCodes.sort((a,b)=>LOCALES[a].nativeName.localeCompare(LOCALES[b].nativeName))
    .map(code=>opt(code,LOCALES[code].nativeName,selected)).join('');
}
function languageControl(){
  return '<label class="language-switch" title="'+esc(tr('selectLanguage','Sprache wählen'))+'">'+
    '<span class="sr-only">'+esc(tr('language','Sprache'))+'</span><select aria-label="'+esc(tr('selectLanguage','Sprache wählen'))+'" data-locale>'+
    localeOptions()+'</select></label>';
}
