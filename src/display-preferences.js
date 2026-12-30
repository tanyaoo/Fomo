// The main workspace and native note windows use the same reading preferences.
export function applyDisplayPreferences(value){
  const p=window.MemoCore.displayPreferences(value),body=document.body;
  window.MemoAccent?.apply(p.accentTheme);
  const local=p.font.startsWith('local:')?p.font.slice(6):'';
  const pingfang=/^PingFang SC (Thin|Ultralight|Light|Regular|Medium|Semibold)$/i.exec(local),weights={thin:200,ultralight:100,light:300,regular:400,medium:500,semibold:600};
  const fonts={default:'var(--fl-font-memo)',harmony:'"Fomo HarmonyOS Sans","HarmonyOS Sans SC","Microsoft YaHei",sans-serif','source-han':'"Fomo Source Han Sans","Source Han Sans CN","Noto Sans CJK SC","Microsoft YaHei",sans-serif',system:'-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',serif:'"Songti SC","SimSun",serif'};
  const windows=/Windows/i.test(navigator.userAgent);
  body.style.setProperty('--memo-font-family',pingfang?'"PingFang SC","Microsoft YaHei",sans-serif':local?`"${local.replace(/["\\]/g,'\\$&')}","Microsoft YaHei",sans-serif`:(fonts[p.font]||fonts.default));
  body.style.setProperty('--memo-font-weight',String(pingfang?weights[pingfang[1].toLowerCase()]:400));
  body.style.setProperty('--memo-font-color',body.classList.contains('dark')?p.fontColorDark:p.fontColorLight);
  body.dataset.displayFont=p.font;
  body.classList.toggle('system-font-sidebar',p.font==='system');
  body.classList.toggle('system-font-win',p.font==='system'&&windows);
  body.style.setProperty('--memo-font-size',p.fontSize+'px');
  body.style.setProperty('--memo-tag-font-size',({13:11,14:12,15:13,16:14,20:16,24:18,28:20,32:22}[p.fontSize]||p.fontSize-2)+'px');
  body.style.setProperty('--memo-line-height',String(p.lineHeight===1.8?1.75:p.lineHeight));
  const listPad={13:20,14:22,15:24,16:26,20:32,24:36,28:40,32:44};
  body.style.setProperty('--memo-ul-padding-left',(listPad[p.fontSize]||22)+'px');
  body.classList.toggle('heatmap-hidden',!p.showHeatmap);
  body.classList.toggle('note-sources-visible',p.showSources);
  document.querySelectorAll('[data-structured-editor]').forEach(node=>node.memoEditor?.setSpellcheck?.(p.spellcheck));
  document.querySelectorAll('.ProseMirror').forEach(node=>node.setAttribute('spellcheck',String(p.spellcheck)));
}

export function sourceLabel(m){
  return {direct:'直接记录',annotation:'引用',reflection:'联想',import:'导入'}[window.MemoCore.sourceOf(m)];
}

// Collapsing affects presentation only; annotations remain separate.
export function referenceGroup(root,label,fold){
  if(!fold)return root;
  const group=document.createElement('details');group.className='reference-fold';
  const summary=document.createElement('summary');summary.textContent=label;
  const content=document.createElement('div');content.className='reference-fold-content';
  group.append(summary,content);root.append(group);return content;
}
