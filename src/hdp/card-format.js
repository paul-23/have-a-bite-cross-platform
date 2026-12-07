(function(root){
  function formatCard(kind,value){
    const text=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
    if(kind!=='black'||!text)return text;
    const normalized=text.replace(/_(?:\s*_)+/g,'________');
    if(normalized.includes('________')||/\?$/.test(normalized))return normalized;
    return normalized.replace(/[.!…]+$/u,'').trimEnd()+' ________.';
  }
  if(typeof module==='object'&&module.exports)module.exports=formatCard;
  else root.formatCard=formatCard;
})(typeof window==='undefined'?globalThis:window);
