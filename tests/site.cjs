// Synthetic sites deliberately send data as soon as their normal event handlers run.
module.exports = function site(chat) {
  return `<!doctype html><meta charset="utf-8"><form>
  <textarea id="${chat ? 'prompt-textarea' : 'ask-input'}"></textarea>
  <button type="submit" ${chat ? 'data-testid="send-button"' : 'aria-label="Submit"'}>Send</button></form>
  <button id="attach">Attach</button><input type="file" multiple hidden>
  <section data-message-author-role="user"><p>My prompt</p></section>
  <article ${chat ? 'data-message-author-role="assistant"' : 'data-testid="answer"'}><p>Initial response</p></article>
  <script>
  const input = document.querySelector('input'), editor = document.querySelector('textarea');
  attach.onclick = () => input.click();
  function send() {
    const text = editor.value;
    const data = ${chat ? "{messages:[{author:{role:'user'},content:{parts:[text]}}]}" : "{query_str:text,params:{}}"};
    fetch('${chat ? '/backend-api/f/conversation' : '/rest/sse/perplexity_ask'}', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).catch(()=>{});
    editor.value = '';
  }
  document.querySelector('form').onsubmit = event => { event.preventDefault(); send(); };
  editor.onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } };
  function upload(files) {
    for(const f of files) fetch('/upload/'+encodeURIComponent(f.name),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f}).catch(()=>{});
  }
  input.onchange = () => upload(input.files);
  document.addEventListener('drop',e=>{e.preventDefault();upload(e.dataTransfer.files)});
  document.addEventListener('paste',e=>{if(e.clipboardData.files.length)upload(e.clipboardData.files)});
  </script>`;
};
