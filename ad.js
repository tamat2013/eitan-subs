// How an ad is drawn, shared by the site and the admin page. Ads are written by visitors.
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// Visitors' HTML is untrusted: the sandbox blocks scripts and forms, links open in a new tab, and the CSP allows only styles and images.
function adFrame(html){
  return html?'<iframe class="adf" sandbox="allow-popups allow-popups-to-escape-sandbox" title="Ad" srcdoc="'+esc('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src https: data:"><base target="_blank">'+html)+'"></iframe>':'';
}
// Ad text is untrusted: escape first, then add only these Markdown tags. Links are http(s) only.
function md(s){
  return esc(s).replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/\S*[^\s.,!?)*])|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`/g,(m,label,href,url,b,i,c)=>
    href||url?'<a href="'+(href||url)+'" target="_blank" rel="noopener nofollow ugc">'+(label||url)+'</a>':b?'<b>'+b+'</b>':i?'<i>'+i+'</i>':'<code>'+c+'</code>');
}
// An ad is an HTML design, or a headline with text.
function adBody(title,text,html){
  return html?adFrame(html):'<h4 dir="auto">'+esc(title)+'</h4><div class="md" dir="auto">'+md(text)+'</div>';
}
