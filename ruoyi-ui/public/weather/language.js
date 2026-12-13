'use strict';
const simplifyChinese=OpenCC.Converter({from:'tw',to:'cn'});
function simplifyNode(node){
 if(node.nodeType===Node.TEXT_NODE){
  if(node.parentElement?.closest('script,style,code,pre'))return;
  const before=node.nodeValue,after=simplifyChinese(before);if(before!==after)node.nodeValue=after;
  return;
 }
 if(node.nodeType!==Node.ELEMENT_NODE)return;
 for(const key of ['title','placeholder','aria-label','alt']){
  const before=node.getAttribute(key);if(before){const after=simplifyChinese(before);if(after!==before)node.setAttribute(key,after)}
 }
 for(const child of node.childNodes)simplifyNode(child);
}
simplifyNode(document.body);
new MutationObserver(records=>{
 for(const record of records){
  if(record.type==='childList')record.addedNodes.forEach(simplifyNode);
  else if(record.type==='attributes'){
   const before=record.target.getAttribute(record.attributeName),after=simplifyChinese(before||'');
   if(before!==after)record.target.setAttribute(record.attributeName,after);
  }else simplifyNode(record.target);
 }
}).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','placeholder','aria-label','alt']});
